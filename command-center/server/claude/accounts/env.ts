// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/routing/claude-account-usage-preparation.ts
/**
 * The environment half of routing a `claude` to an account (ADR-022 item 5, R-ACC-1, R-ACC-2): an account's launch gets
 * `CLAUDE_CONFIG_DIR` set to its home; System default's gets nothing added, so Juan's own `CLAUDE_CONFIG_DIR`, set or not, reaches
 * `claude` exactly as it does without the app (setting it, even to the default path, changes the macOS Keychain identity).
 */
import type { Settings } from '../../../shared/model.ts'
import { isKnownAccount, SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import { accountHome } from './homes.ts'

const CONFIG_DIR = 'CLAUDE_CONFIG_DIR'

export interface AccountEnvOptions {
  dataDir: string
  settings: Pick<Settings, 'claudeAccounts' | 'defaultAccountId'>
  platform?: NodeJS.Platform
}

/**
 * `env` for a launch on `accountId`. System default returns `env` itself. An account returns a copy with `CLAUDE_CONFIG_DIR` set to
 * its home; on Windows, where names match in any letter case, an inherited spelling is replaced in place so the child never sees two.
 * Throws for an id that is not System default or an account of `settings`: the launch re-resolves a removed account before this.
 */
export function accountEnv(env: NodeJS.ProcessEnv, accountId: string, { dataDir, settings, platform = process.platform }: AccountEnvOptions): NodeJS.ProcessEnv {
  if (accountId === SYSTEM_ACCOUNT) return env
  if (!isKnownAccount(accountId, settings)) throw new Error('Unknown Claude account')
  const home = accountHome(dataDir, accountId)
  const same = (key: string) => (platform === 'win32' ? key.toUpperCase() === CONFIG_DIR : key === CONFIG_DIR)
  const out: NodeJS.ProcessEnv = {}
  let placed = false
  for (const [key, value] of Object.entries(env)) {
    if (!same(key)) out[key] = value
    else if (!placed) {
      out[key] = home
      placed = true
    }
  }
  if (!placed) out[CONFIG_DIR] = home
  return out
}
