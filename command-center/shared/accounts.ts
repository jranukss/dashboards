/**
 * Which Claude account a new session runs on (ADR-022, R-ACC-1, R-ACC-3). One pure function, used by
 * the server when it records a session and by the UI when it shows one, so both always agree.
 */
import type { ClaudeAccount, Project, Settings } from './model.ts'

/** System default: Juan's own `~/.claude` login. Always there, not removable, never given a `CLAUDE_CONFIG_DIR` (R-ACC-1). */
export const SYSTEM_ACCOUNT = 'system'

export interface ResolvedAccount {
  accountId: string
  /** Which rule chose it: the project's own account, the global default, or System default. */
  source: 'project' | 'default' | 'system'
  /** False for a signed-out account: it is returned, never skipped, so the caller can say why nothing starts (R-ACC-8). */
  usable: boolean
  reason?: 'signed-out'
}

type AccountSettings = Pick<Settings, 'claudeAccounts' | 'defaultAccountId'>

/** The account a session owned by `project` would run on; no project is a general conversation, which follows the global default. */
export function resolveAccount({ project, settings }: { project?: Pick<Project, 'accountId'>; settings: AccountSettings }): ResolvedAccount {
  const known = (id: string | undefined): id is string => id === SYSTEM_ACCOUNT || (id !== undefined && !!findAccount(id, settings))
  if (known(project?.accountId)) return answer(project.accountId, 'project', settings)
  // `system` as the default means the same as no default.
  const fallback = settings.defaultAccountId
  if (known(fallback) && fallback !== SYSTEM_ACCOUNT) return answer(fallback, 'default', settings)
  return answer(SYSTEM_ACCOUNT, 'system', settings)
}

function answer(accountId: string, source: ResolvedAccount['source'], settings: AccountSettings): ResolvedAccount {
  if (findAccount(accountId, settings)?.signedIn === 'no') return { accountId, source, usable: false, reason: 'signed-out' }
  return { accountId, source, usable: true }
}

/** Whether `id` is System default or an account Juan added. */
export const isKnownAccount = (id: string, settings: AccountSettings): boolean => id === SYSTEM_ACCOUNT || findAccount(id, settings) !== undefined

function findAccount(id: string, settings: AccountSettings): ClaudeAccount | undefined {
  return settings.claudeAccounts?.find((a) => a.id === id)
}

/** The name Juan sees for an account. */
export function accountLabel(id: string, settings: AccountSettings): string {
  if (id === SYSTEM_ACCOUNT) return 'System default'
  return findAccount(id, settings)?.label ?? 'Removed account'
}

/** How Add account hands the sign-in link over (ADR-022 item 9): our opener opens it, the link is only returned, or the page code is pasted back. */
export type SignInMode = 'open' | 'copy' | 'code'

/** The `account.signIn` event of the event stream (T21.05): where one sign-in attempt is. Every state but `waiting` ends the attempt. */
export interface AccountSignInEvent {
  attemptId: string
  state: 'waiting' | 'done' | 'duplicate' | 'failed' | 'timed-out' | 'cancelled'
  /** Why it ended without an account, in words for Juan: set for `failed`, `timed-out` and `duplicate`. Never carries output of the CLI. */
  reason?: string
  /** For `duplicate`: the label the account already has. */
  label?: string
}
