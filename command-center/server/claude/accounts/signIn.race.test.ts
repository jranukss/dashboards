import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AccountSignInEvent } from '../../../shared/accounts.ts'
import { hostEnv } from '../../host/paths.ts'
import { STUB_CLAUDE, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'

// The login read is held open by the test, to cancel while it is pending (CR21.05-01).
const gate: { release?: () => void; reading?: () => void } = {}
vi.mock('./identity.ts', async (original) => ({
  ...(await original<typeof import('./identity.ts')>()),
  readLogin: async () => {
    gate.reading?.()
    await new Promise<void>((resolve) => (gate.release = resolve))
    return { email: 'late@example.test', orgId: 'org-1' }
  },
}))

const { createSignIn } = await import('./signIn.ts')

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

describe('sign-in settled while the login is read (CR21.05-01)', () => {
  it('T21.05 a cancel while readLogin is pending saves no account and leaves no home', async () => {
    root = tempFolder('cc-signin-race-')
    const dataDir = path.join(root, 'data')
    mkdirSync(dataDir)
    const backend: StoreBackend = { load: async () => emptyStore(), save: async () => {}, watch: () => () => {} }
    const store = await openStore(backend)
    const events: AccountSignInEvent[] = []
    const host = hostEnv({ ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: root, CC_OPENER_LOG: path.join(root, 'o.log'), CC_STUB_LOGIN: 'ok' })
    const signIn = createSignIn({ store, dataDir, host, publish: (e) => void events.push(e), log: () => {} })
    const reading = new Promise<void>((resolve) => (gate.reading = resolve))
    const started = await signIn.start({ label: 'QA', mode: 'copy' })
    expect(started.ok).toBe(true)
    await reading
    expect(await signIn.cancel((started as { attemptId: string }).attemptId)).toEqual({ ok: true })
    gate.release?.()
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(store.get().settings.claudeAccounts ?? []).toEqual([])
    expect(events.map((e) => e.state)).toEqual(['waiting', 'cancelled'])
    await store.close()
  })
})
