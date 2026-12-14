/**
 * The Claude account routes of the helper (T21.05, ADR-022 item 9): `POST /api/accounts/sign-in {label, mode}` starts an attempt
 * and answers `{attemptId, link?}` once the CLI has printed its link; `POST /api/accounts/sign-in/:attempt/code {code}` hands a pasted
 * code to it; `POST /api/accounts/sign-in/:attempt/cancel` ends it; `POST /api/accounts/:id/check` asks whether the account is still
 * signed in and answers `{signedIn}`. Where an attempt stands is the `account.signIn` event of the event stream. A refusal answers
 * `{error}` written for Juan. Every route is behind the localhost guard of the router (R-RUN-2).
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { SignIn } from '../claude/accounts/signIn.ts'

export interface AccountRoutesDeps {
  signIn: Promise<SignIn>
  /** `checkSignedIn` on the open store; undefined for an id that is not an account Juan added. */
  check: (accountId: string) => Promise<'yes' | 'no' | 'unknown' | undefined>
}

export function accountRoutes({ signIn, check }: AccountRoutesDeps): Route[] {
  const answer = (res: Parameters<typeof send>[0], done: { ok: true } | { ok: false; status: number; error: string }) => (done.ok ? send(res, 200, {}) : send(res, done.status, { error: done.error }))
  return [
    {
      method: 'POST',
      path: '/api/accounts/sign-in',
      handler: async ({ res, body }) => {
        const { label, mode } = (body ?? {}) as { label?: unknown; mode?: unknown }
        const started = await (await signIn).start({ label, mode })
        return started.ok ? send(res, 200, { attemptId: started.attemptId, ...(started.link && { link: started.link }) }) : send(res, started.status, { error: started.error })
      },
    },

    {
      method: 'POST',
      path: '/api/accounts/sign-in/:attempt/code',
      maxBodyBytes: 8 * 1024,
      handler: async ({ res, params, body }) => answer(res, (await signIn).submitCode(params.attempt!, (body as { code?: unknown } | null)?.code)),
    },

    {
      method: 'POST',
      path: '/api/accounts/sign-in/:attempt/cancel',
      handler: async ({ res, params }) => answer(res, await (await signIn).cancel(params.attempt!)),
    },

    {
      method: 'POST',
      path: '/api/accounts/:id/check',
      handler: async ({ res, params }) => {
        const signedIn = await check(params.id!)
        return signedIn ? send(res, 200, { signedIn }) : send(res, 404, { error: 'No such Claude account.' })
      },
    },
  ]
}
