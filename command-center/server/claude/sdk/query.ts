/**
 * The `query()` the chat session manager calls (ADR-014): the Agent SDK's own, or the scripted fake of
 * `tests/fixtures/fake-sdk.ts` when `CC_FAKE_SDK=1` (tests and `npm run dev:fixtures`, R-Q-3).
 *
 * The fake is only reachable when the build allows it. `__CC_FAKE_SDK__` is set by `electron.vite.config.ts`: false for
 * a plain `app:build`, so the import below is dropped from the bundle and a packaged app can never run it; true for
 * `app:dev` and for the build `e2e:app` makes (`CC_BUNDLE_FAKE_SDK=1`). Unbundled (vitest, vite dev) it is undefined: allowed.
 */
import type { query } from '@anthropic-ai/claude-agent-sdk'

declare const __CC_FAKE_SDK__: boolean | undefined

export type QueryImpl = typeof query

export async function loadQuery(env: NodeJS.ProcessEnv = process.env): Promise<QueryImpl> {
  if (env.CC_FAKE_SDK === '1' && (typeof __CC_FAKE_SDK__ === 'undefined' || __CC_FAKE_SDK__)) {
    return (await import('../../../tests/fixtures/fake-sdk.ts')).fakeQuery
  }
  return (await import('@anthropic-ai/claude-agent-sdk')).query
}
