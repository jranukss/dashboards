/**
 * `POST /api/accounts/:id/provision` (T21.02): runs the sharing of System default's settings, memory and history into the account's
 * home and answers `{report}`, one entry per thing shared. Only for tests and Settings to call; T21.05 runs it after a sign-in.
 */
import { accountHome, isAccountId } from '../claude/accounts/homes.ts'
import { provisionAccount } from '../claude/accounts/provision.ts'
import type { HostEnv } from '../host/paths.ts'
import { claudeHome } from '../host/paths.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Store } from '../store/store.ts'

export interface AccountProvisionContext {
  store: Store
  dataDir: string
  host: HostEnv
}

export function accountProvisionRoutes(context: () => Promise<AccountProvisionContext>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/accounts/:id/provision',
      handler: async ({ res, params }) => {
        const { store, dataDir, host } = await context()
        const id = params.id
        if (!isAccountId(id) || !store.get().settings.claudeAccounts?.some((account) => account.id === id)) return send(res, 404, { error: 'That Claude account is not there.' })
        const report = await provisionAccount({ defaultHome: claudeHome(host).path, accountHome: accountHome(dataDir, id), platform: host.platform, userHome: host.home })
        return send(res, 200, { report })
      },
    },
  ]
}
