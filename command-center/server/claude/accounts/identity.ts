// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/sign-in/claude-account-folder.ts and claude-duplicate-account.ts
/**
 * Who is signed in to a Claude home, and whether they still are (ADR-022 item 9, R-ACC-2, R-ACC-7, R-ACC-9). Identity comes
 * only from `.claude.json` `oauthAccount` (email, organisation id and name); no credential is read here. `checkSignedIn` asks the
 * CLI (`claude auth status`) and falls back to the presence of `oauthAccount` when the CLI cannot answer that question.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ClaudeAccount, Settings } from '../../../shared/model.ts'
import { SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import { claudeBin } from '../../host/locate.ts'
import { claudeHome } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import { killTree, spawnChild } from '../../host/processes.ts'
import type { Store } from '../../store/store.ts'
import { accountEnv } from './env.ts'
import { accountHome } from './homes.ts'

/** How long `claude auth status` gets before the answer is "can't tell" (R-ACC-8). */
export const STATUS_TIMEOUT_MS = 15_000
/** An account checked longer ago than this is checked again before a launch on it. */
export const STALE_AFTER_MS = 60 * 60 * 1000

export interface Login {
  email: string
  orgId?: string
  orgName?: string
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined)

/** The state file the CLI keeps `oauthAccount` in: inside the config dir when one is set, else `~/.claude.json` (System default). */
export function stateFile(host: HostEnv, home: string, setBy: string | undefined): string {
  const p = host.platform === 'win32' ? path.win32 : path.posix
  return setBy ? p.join(home, '.claude.json') : p.join(host.home, '.claude.json')
}

/** The sign-in a state file holds, or undefined when it is missing, unreadable or has no email. */
export async function readLogin(file: string): Promise<Login | undefined> {
  let state: unknown
  try {
    state = JSON.parse((await readFile(file, 'utf8')).replace(/^﻿/, ''))
  } catch {
    return undefined
  }
  const account = state && typeof state === 'object' ? (state as { oauthAccount?: unknown }).oauthAccount : undefined
  if (!account || typeof account !== 'object') return undefined
  const { emailAddress, organizationUuid, organizationName } = account as Record<string, unknown>
  const email = text(emailAddress)
  if (!email) return undefined
  return { email, orgId: text(organizationUuid), orgName: text(organizationName) }
}

/** The login of account `accountId`, System default included. */
export function readAccountLogin(host: HostEnv, dataDir: string, accountId: string): Promise<Login | undefined> {
  if (accountId === SYSTEM_ACCOUNT) {
    const home = claudeHome(host)
    return readLogin(stateFile(host, home.path, home.setBy))
  }
  return readLogin(stateFile(host, accountHome(dataDir, accountId), 'CLAUDE_CONFIG_DIR'))
}

/** Missing organization IDs permit an email-only match (Orca `isSameClaudeLogin`). */
export function sameLogin(a: Pick<Login, 'email' | 'orgId'>, b: Pick<Login, 'email' | 'orgId'>): boolean {
  return a.email.trim().toLowerCase() === b.email.trim().toLowerCase() && (!a.orgId || !b.orgId || a.orgId === b.orgId)
}

/** What `claude auth status` said: signed in or out, or nothing usable. A timeout is `unknown`, a CLI without the command is `unsupported`. */
type Status = 'yes' | 'no' | 'unknown' | 'unsupported'

function authStatus(exe: string, env: NodeJS.ProcessEnv, host: HostEnv, timeoutMs: number): Promise<Status> {
  return new Promise((resolve) => {
    const child = spawnChild(exe, ['auth', 'status', '--json'], { env })
    let out = ''
    let settled = false
    const finish = (status: Status) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(status)
    }
    const timer = setTimeout(() => {
      if (child.pid !== undefined) void killTree(child.pid, host)
      finish('unknown')
    }, timeoutMs)
    child.stdout?.on('data', (chunk) => (out += chunk))
    child.on('error', () => finish('unknown'))
    child.on('close', () => {
      // The CLI exits non-zero when signed out and still prints the JSON; only the `loggedIn` flag is read.
      try {
        const { loggedIn } = JSON.parse(out) as { loggedIn?: unknown }
        if (typeof loggedIn === 'boolean') return finish(loggedIn ? 'yes' : 'no')
      } catch {
        // Not JSON: an older CLI answers an unknown command in words.
      }
      finish('unsupported')
    })
  })
}

export interface CheckDeps {
  store: Store
  dataDir: string
  host: HostEnv
  timeoutMs?: number
  now?: () => number
}

/**
 * Whether account `accountId` is still signed in: `claude auth status` with the account's `CLAUDE_CONFIG_DIR`, else whether its
 * `.claude.json` has `oauthAccount`; what cannot be told is `unknown` (never a guess of `no`, which blocks sessions). Writes `signedIn`
 * and `checkedAt` on the account and answers the result; System default and a removed account have no record and answer undefined.
 */
export async function checkSignedIn({ store, dataDir, host, timeoutMs = STATUS_TIMEOUT_MS, now = Date.now }: CheckDeps, accountId: string): Promise<ClaudeAccount['signedIn'] | undefined> {
  const settings: Pick<Settings, 'claudeAccounts' | 'defaultAccountId'> = store.get().settings
  if (!settings.claudeAccounts?.some((a) => a.id === accountId)) return undefined
  const bin = claudeBin(host)
  let signedIn: ClaudeAccount['signedIn'] = 'unknown'
  if (bin.found) {
    const status = await authStatus(bin.path, accountEnv(host.env, accountId, { dataDir, settings, platform: host.platform }), host, timeoutMs)
    signedIn = status === 'unsupported' ? ((await readAccountLogin(host, dataDir, accountId)) ? 'yes' : 'no') : status
  }
  const checkedAt = now()
  store.apply((draft) => {
    const record = draft.settings.claudeAccounts?.find((a) => a.id === accountId)
    if (record) Object.assign(record, { signedIn, checkedAt })
  })
  return signedIn
}

/** `checkSignedIn` only when the account was never checked or was checked more than an hour ago (before a launch on it). */
export async function checkIfStale(deps: CheckDeps, accountId: string): Promise<void> {
  const record = deps.store.get().settings.claudeAccounts?.find((a) => a.id === accountId)
  if (!record) return
  if (record.checkedAt !== undefined && (deps.now ?? Date.now)() - record.checkedAt <= STALE_AFTER_MS) return
  await checkSignedIn(deps, accountId)
}
