/**
 * Which account a launch runs on (ADR-022 items 4 and 5, R-ACC-4): the one written on the session when it was made, read at every
 * start, continue, chat/terminal switch and restart, never re-resolved from the project. Only an account that has since been removed
 * is replaced, by the project's current one, and the record is rewritten. A signed-out account is refused before anything spawns.
 */
import { accountLabel, isKnownAccount, resolveAccount, SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { claudeHome } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import type { Store } from '../../store/store.ts'
import type { Refusal } from '../start.ts'
import { accountEnv } from './env.ts'
import { accountHome } from './homes.ts'

export type SessionAccount =
  | {
      ok: true
      accountId: string
      /** The Claude home of the account: where its transcripts are. */
      home: string
      /** `env` with the account's `CLAUDE_CONFIG_DIR`; System default's is `env` itself. */
      env: (base: NodeJS.ProcessEnv) => NodeJS.ProcessEnv
    }
  | { ok: false; refusal: Refusal }

export interface LaunchDeps {
  store: Store
  dataDir: string
  host: HostEnv
  log: (message: string) => void
}

/** The Claude home of `accountId`: System default's own, or the account's folder under the data folder. */
export const homeOf = (host: HostEnv, dataDir: string, accountId: string): string => (accountId === SYSTEM_ACCOUNT ? claudeHome(host).path : accountHome(dataDir, accountId))

function projectOf(data: ReturnType<Store['get']>, session: ClaudeSession) {
  const { owner } = session
  const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? data.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
  return data.projects.find((p) => p.id === projectId)
}

/** The account the launch of `session` runs on, or why it must not start. */
export function sessionAccount({ store, dataDir, host, log }: LaunchDeps, session: ClaudeSession): SessionAccount {
  let accountId = session.accountId
  if (!isKnownAccount(accountId, store.get().settings)) {
    const data = store.get()
    const now = resolveAccount({ project: projectOf(data, session), settings: data.settings }).accountId
    log(`Session ${session.id} was on removed account ${accountId}; now on ${now}`)
    store.apply((draft) => {
      const record = draft.sessions.find((s) => s.id === session.id)
      if (record) record.accountId = now
    })
    accountId = now
  }
  const { settings } = store.get()
  if (settings.claudeAccounts?.find((a) => a.id === accountId)?.signedIn === 'no') {
    const reason = `${accountLabel(accountId, settings)} is signed out`
    return { ok: false, refusal: { ok: false, status: 409, error: `Couldn't start Claude: ${reason}`, reason, code: 'account-signed-out', accountId } }
  }
  const home = homeOf(host, dataDir, accountId)
  return { ok: true, accountId, home, env: (base) => accountEnv(base, accountId, { dataDir, settings, platform: host.platform }) }
}

/**
 * What the lean calls (weekly sync, agenda, command bar) run on: the global default (TQ-031 = A), read at each call so a change in
 * Settings applies to the next one. `env` is `base` with that account's home; `home` is where its transcripts are.
 */
export function defaultAccount({ store, dataDir, host }: Pick<LaunchDeps, 'store' | 'dataDir' | 'host'>, base: NodeJS.ProcessEnv): { env: NodeJS.ProcessEnv; home: string } {
  const { settings } = store.get()
  const { accountId } = resolveAccount({ settings })
  return { env: accountEnv(base, accountId, { dataDir, settings, platform: host.platform }), home: homeOf(host, dataDir, accountId) }
}
