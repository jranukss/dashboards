// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/claude-profile-homes.ts and claude-profile-paths.ts
/**
 * Where each Claude account keeps its files (ADR-022, R-ACC-2, R-ACC-6): `<dataDir>/claude-accounts/<id>/home`, one Claude
 * home per account, beside System default's own (R-OS-1). The id is the only thing that reaches a path, and only after it is
 * checked, so nothing Juan types ever becomes part of one.
 */
import { realpathSync } from 'node:fs'
import path from 'node:path'
import { SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { Settings } from '../../../shared/model.ts'
import { claudeHome } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'

/** The folder under the data folder that holds the account homes; never backed up, imported or logged (R-ACC-9). */
export const ACCOUNTS_DIR = 'claude-accounts'

const ACCOUNT_ID = /^[a-z0-9-]{8,40}$/

/** An id made only of the characters a folder name can safely take. `system` is not one: System default has no folder of ours. */
export const isAccountId = (id: unknown): id is string => typeof id === 'string' && ACCOUNT_ID.test(id)

/** The Claude home of account `id`. Throws on an id that is not plain, so no path is ever built from user input. */
export function accountHome(dataDir: string, id: string): string {
  if (!isAccountId(id)) throw new Error('Invalid Claude account id')
  return path.join(dataDir, ACCOUNTS_DIR, id, 'home')
}

const absent = (e: unknown) => ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException)?.code ?? '')

/** Resolves links and on-disk casing in the part of `file` that exists, so two spellings of one folder compare equal. */
function canonicalPath(file: string): string {
  const resolved = path.resolve(file)
  try {
    return realpathSync.native(resolved)
  } catch (e) {
    if (!absent(e)) throw e
    const parent = path.dirname(resolved)
    return parent === resolved ? resolved : path.join(canonicalPath(parent), path.basename(resolved))
  }
}

/** One Claude home and whose it is: `system` for System default's, else the account's id. */
export interface HomeEntry {
  accountId: string
  home: string
}

/**
 * Every Claude home Command Center reads: System default's first, then each account's, each folder once even when two
 * paths lead to it. Folders that are not made yet are listed too; the readers skip what is not there (CR21.01-02).
 */
export function claudeHomeEntries(host: HostEnv, dataDir: string, settings: Pick<Settings, 'claudeAccounts'>): HomeEntry[] {
  const entries: HomeEntry[] = []
  const seen = new Set<string>()
  const add = (accountId: string, home: string) => {
    let key: string
    try {
      key = canonicalPath(home)
    } catch {
      key = path.resolve(home)
    }
    if (host.platform === 'win32') key = key.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    entries.push({ accountId, home })
  }
  add(SYSTEM_ACCOUNT, claudeHome(host).path)
  for (const account of settings.claudeAccounts ?? []) if (isAccountId(account.id)) add(account.id, accountHome(dataDir, account.id))
  return entries
}

/** The homes of `claudeHomeEntries`, as paths. */
export const claudeHomes = (host: HostEnv, dataDir: string, settings: Pick<Settings, 'claudeAccounts'>): string[] => claudeHomeEntries(host, dataDir, settings).map((e) => e.home)
