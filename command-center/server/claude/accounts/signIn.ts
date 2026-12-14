// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/sign-in/claude-login-session.ts, claude-pasted-code-login.ts and claude-login-process-termination.ts
/**
 * Adding a Claude account (ADR-022 item 9, R-ACC-2, R-ACC-7): runs Claude's own `claude auth login` in a new, empty home,
 * reads the sign-in link it prints, and learns who signed in from `.claude.json`. One attempt at a time; it ends signed in
 * (`done`), as a copy of an account Juan already has (`duplicate`), `failed`, `timed-out` after ten minutes, or `cancelled`,
 * and every ending but `done` ends the whole `claude` process tree and deletes the new home.
 *
 * The link, a pasted code and what the CLI prints can carry a login in flight, so none of them is logged, stored or put in an
 * event: the log has the attempt id, the state and the CLI version.
 */
import { randomBytes } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import type { ChildProcess } from 'node:child_process'
import { accountLabel, SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { AccountSignInEvent, SignInMode } from '../../../shared/accounts.ts'
import type { ClaudeAccount } from '../../../shared/model.ts'
import { ANSI } from '../../../shared/visibleText.ts'
import { claudeBin } from '../../host/locate.ts'
import { open as openLink } from '../../host/opener.ts'
import type { OpenResult } from '../../host/opener.ts'
import type { HostEnv } from '../../host/paths.ts'
import { killTree, spawnChild } from '../../host/processes.ts'
import type { Store } from '../../store/store.ts'
import { readCliVersion } from '../version.ts'
import { accountEnv } from './env.ts'
import { accountHome } from './homes.ts'
import { readAccountLogin, readLogin, sameLogin, stateFile } from './identity.ts'

/** Allow time to copy the link into a private window and sign in (Orca `LOGIN_TIMEOUT_MS`). */
export const LOGIN_TIMEOUT_MS = 600_000
/** How long a sign-in that must hand the link over waits for the CLI to print one. */
export const LINK_WAIT_MS = 30_000
/** How long a process gets to be gone after it was told to end. */
const END_WAIT_MS = 10_000
const MAX_SCAN_CHARS = 8_000
const MAX_LABEL_CHARS = 60
const MAX_CODE_CHARS = 2_000

const CLAUDE_AUTHORIZE_HOSTS = new Set(['claude.com', 'claude.ai'])
// Claude 2.1.330+ shortens the full /cai/ link to /oauth/authorize without code or redirect_uri (Orca).
const CLAUDE_AUTHORIZE_PATHS = new Set(['/cai/oauth/authorize', '/oauth/authorize'])
const DENIED = /\baccess_denied\b|authorization (?:request )?(?:was )?denied|sign-?in (?:was )?denied|login (?:was )?denied/i

const REASONS = {
  busy: 'A sign-in is already waiting. Finish it or cancel it first.',
  noClaude: "Claude Code isn't installed on this machine",
  noLink: 'Claude did not show a sign-in link. Try again, or update Claude Code.',
  denied: 'Claude sign-in was denied. Please try again.',
  ended: 'Claude sign-in ended without signing in. Please try again.',
  noAccount: 'Claude finished, but no account was signed in. Please try again.',
  rejectedCode: 'Claude did not accept that code. Start the sign-in again.',
  timedOut: 'Claude sign-in took too long to finish.',
  start: 'Claude could not be started.',
} as const

/** The sign-in link in what the CLI has printed so far: an https address on Claude's authorize page, followed by whitespace so a link cut between two chunks is never taken. */
export function parseSignInLink(output: string): string | undefined {
  const plain = output.replace(ANSI, '')
  for (const match of plain.matchAll(/(https:\/\/\S+)\s/g)) {
    try {
      const url = new URL(match[1]!)
      if (CLAUDE_AUTHORIZE_HOSTS.has(url.hostname) && CLAUDE_AUTHORIZE_PATHS.has(url.pathname)) return url.toString()
    } catch {
      // Not a link; keep scanning.
    }
  }
  return undefined
}

export type StartResult = { ok: true; attemptId: string; link?: string } | { ok: false; status: number; error: string }
export type StepResult = { ok: true } | { ok: false; status: number; error: string }

export interface SignInDeps {
  store: Store
  dataDir: string
  host: HostEnv
  /** The event stream: where each state of an attempt goes. */
  publish: (event: AccountSignInEvent) => void
  /** One line per state: attempt id, state and CLI version only. */
  log: (message: string) => void
  /** Opens the link in `open` mode; replaced in tests. */
  open?: (link: string) => Promise<OpenResult>
  /** After a new account is saved: its provisioning and hooks (T21.02, T21.04). A failure is logged, the account stays. */
  afterSaved?: (account: ClaudeAccount) => Promise<void>
  timeoutMs?: number
  linkWaitMs?: number
  now?: () => number
}

export interface SignIn {
  start(request: { label: unknown; mode: unknown }): Promise<StartResult>
  submitCode(attemptId: string, code: unknown): StepResult
  cancel(attemptId: string): Promise<StepResult>
  /** Ends the attempt that is waiting, if any (the helper is closing). */
  close(): Promise<void>
}

interface Attempt {
  id: string
  mode: SignInMode
  label: string
  child: ChildProcess
  home: string
  scanned: string
  link?: string
  codeSent: boolean
  settled: boolean
  timer: NodeJS.Timeout
  exited: Promise<void>
}

export function createSignIn(deps: SignInDeps): SignIn {
  const { store, dataDir, host, publish, log } = deps
  const open = deps.open ?? ((link: string) => openLink(link, { host }))
  const timeoutMs = deps.timeoutMs ?? LOGIN_TIMEOUT_MS
  const now = deps.now ?? Date.now
  let active: Attempt | undefined
  /** Set from the check for a waiting attempt until `active` is, so two requests together cannot both start one. */
  let starting = false

  const say = (id: string, message: string) => log(`sign-in ${id}: ${message}`)

  /** Ends the process tree and waits until the process is gone. */
  async function endProcess(attempt: Attempt): Promise<void> {
    if (attempt.child.pid !== undefined && attempt.child.exitCode === null) await killTree(attempt.child.pid, host)
    await Promise.race([attempt.exited, new Promise((resolve) => setTimeout(resolve, END_WAIT_MS).unref())])
  }

  /** Ends the attempt once: the process, the new home (unless it became an account), then the event. */
  async function settle(attempt: Attempt, event: Omit<AccountSignInEvent, 'attemptId'>, keepHome = false): Promise<void> {
    if (attempt.settled) return
    attempt.settled = true
    clearTimeout(attempt.timer)
    await endProcess(attempt)
    if (!keepHome) await rm(path.dirname(attempt.home), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => undefined)
    if (active === attempt) active = undefined
    say(attempt.id, event.state)
    publish({ attemptId: attempt.id, ...event })
  }

  /** The CLI ended: who signed in, and is that a new account. */
  async function finish(attempt: Attempt): Promise<void> {
    const login = await readLogin(stateFile(host, attempt.home, 'CLAUDE_CONFIG_DIR'))
    if (!login) return settle(attempt, { state: 'failed', reason: REASONS.noAccount })
    const accounts = store.get().settings.claudeAccounts ?? []
    const known = [{ id: SYSTEM_ACCOUNT, login: await readAccountLogin(host, dataDir, SYSTEM_ACCOUNT) }, ...accounts.map((a) => ({ id: a.id, login: a.email ? { email: a.email, orgId: a.orgId } : undefined }))]
    // A cancel, a timeout or an exit settled the attempt while the files were read: its home is gone, so nothing is saved.
    if (attempt.settled) return
    const same = known.find((k) => k.login && sameLogin(k.login, login))
    if (same) return settle(attempt, { state: 'duplicate', label: accountLabel(same.id, store.get().settings), reason: 'That Claude account is already added.' })
    const at = now()
    const account: ClaudeAccount = { id: path.basename(path.dirname(attempt.home)), label: attempt.label, email: login.email, ...(login.orgName && { orgName: login.orgName }), ...(login.orgId && { orgId: login.orgId }), addedAt: at, signedIn: 'yes', checkedAt: at }
    store.apply((draft) => {
      ;(draft.settings.claudeAccounts ??= []).push(account)
    })
    await deps.afterSaved?.(account).catch((e: Error) => say(attempt.id, `set-up after sign-in failed: ${e.name}`))
    return settle(attempt, { state: 'done' }, true)
  }

  function onOutput(attempt: Attempt, chunk: Buffer): void {
    attempt.scanned = `${attempt.scanned}${chunk.toString()}`.slice(-MAX_SCAN_CHARS)
    if (DENIED.test(attempt.scanned)) void settle(attempt, { state: 'failed', reason: REASONS.denied })
  }

  async function start({ label, mode }: { label: unknown; mode: unknown }): Promise<StartResult> {
    const name = typeof label === 'string' ? label.trim() : ''
    if (!name || name.length > MAX_LABEL_CHARS || [...name].some((c) => c.charCodeAt(0) < 0x20)) return { ok: false, status: 400, error: `Give the account a name of up to ${MAX_LABEL_CHARS} characters.` }
    if (mode !== 'open' && mode !== 'copy' && mode !== 'code') return { ok: false, status: 400, error: 'Say how to sign in: open, copy or code.' }
    if (active || starting) return { ok: false, status: 409, error: REASONS.busy }
    const bin = claudeBin(host)
    if (!bin.found) return { ok: false, status: 409, error: REASONS.noClaude }

    starting = true
    const id = `acc-${randomBytes(6).toString('hex')}`
    const home = accountHome(dataDir, id)
    // The id is not an account yet: the env is built as if it were, so the account's own routing is the one used.
    const pending: ClaudeAccount = { id, label: name, addedAt: now(), signedIn: 'unknown' }
    const env = accountEnv(host.env, id, { dataDir, settings: { claudeAccounts: [pending] }, platform: host.platform })
    let version: Awaited<ReturnType<typeof readCliVersion>>
    try {
      await mkdir(home, { recursive: true })
      version = await readCliVersion(bin.path, host.env)
    } catch (e) {
      starting = false
      await rm(path.dirname(home), { recursive: true, force: true }).catch(() => undefined)
      throw e
    }
    const child = spawnChild(bin.path, ['auth', 'login'], { env, openStdin: true, cwd: home })
    const exited = new Promise<void>((resolve) => child.once('close', () => resolve()))
    const attempt: Attempt = { id, mode, label: name, child, home, scanned: '', codeSent: false, settled: false, exited, timer: setTimeout(() => void settle(attempt, { state: 'timed-out', reason: REASONS.timedOut }), timeoutMs) }
    attempt.timer.unref()
    active = attempt
    starting = false
    say(id, `started, Claude Code ${version.state === 'unreadable' ? 'version unknown' : version.version}`)

    return new Promise<StartResult>((resolve) => {
      let answered = false
      const answer = (result: StartResult) => {
        if (answered) return
        answered = true
        clearTimeout(linkTimer)
        resolve(result)
      }
      const fail = (reason: string, status = 502) => {
        answer({ ok: false, status, error: reason })
        void settle(attempt, { state: 'failed', reason })
      }
      // A link that must be handed over and never comes ends the attempt now, not after ten minutes.
      const linkTimer = setTimeout(() => (mode === 'open' ? answer({ ok: true, attemptId: id }) : fail(REASONS.noLink)), deps.linkWaitMs ?? LINK_WAIT_MS)
      linkTimer.unref()
      const onChunk = (chunk: Buffer) => {
        onOutput(attempt, chunk)
        if (attempt.link || attempt.settled) return
        const link = parseSignInLink(attempt.scanned)
        if (!link) return
        attempt.link = link
        say(id, 'waiting')
        publish({ attemptId: id, state: 'waiting' })
        // The answer waits for the opener, so a caller that sees it knows the link was handed to the browser (or why it was not).
        if (mode === 'open') void open(link).then((r) => (!r.ok && say(id, 'the link could not be opened'), answer({ ok: true, attemptId: id, link })))
        else answer({ ok: true, attemptId: id, link })
      }
      child.stdout?.on('data', onChunk)
      child.stderr?.on('data', onChunk)
      child.on('error', () => fail(REASONS.start))
      child.on('close', (code) => {
        if (attempt.settled) return
        if (code === 0) return void finish(attempt)
        const reason = attempt.codeSent ? REASONS.rejectedCode : attempt.link ? REASONS.ended : REASONS.noLink
        fail(reason)
      })
    })
  }

  function submitCode(attemptId: string, code: unknown): StepResult {
    const attempt = active
    if (!attempt || attempt.id !== attemptId || attempt.settled) return { ok: false, status: 404, error: 'That sign-in is not waiting any more.' }
    if (attempt.mode !== 'code') return { ok: false, status: 409, error: 'This sign-in does not take a pasted code.' }
    if (!attempt.link) return { ok: false, status: 409, error: 'Wait for the sign-in link first.' }
    if (attempt.codeSent) return { ok: false, status: 409, error: 'A code was already sent. Start the sign-in again if it did not work.' }
    const text = typeof code === 'string' ? code.trim() : ''
    if (!text || text.length > MAX_CODE_CHARS || [...text].some((c) => c.charCodeAt(0) < 0x20)) return { ok: false, status: 400, error: 'Paste the code from the sign-in page.' }
    attempt.codeSent = true
    attempt.child.stdin?.write(`${text}\n`)
    return { ok: true }
  }

  async function cancel(attemptId: string): Promise<StepResult> {
    const attempt = active
    if (!attempt || attempt.id !== attemptId || attempt.settled) return { ok: false, status: 404, error: 'That sign-in is not waiting any more.' }
    await settle(attempt, { state: 'cancelled' })
    return { ok: true }
  }

  return {
    start,
    submitCode,
    cancel,
    close: async () => {
      if (active) await settle(active, { state: 'cancelled' })
    },
  }
}
