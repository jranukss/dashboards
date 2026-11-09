import { rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { afterAll, describe, expect, it } from 'vitest'
import { dataFolder, runScript } from '../../../tests/hook-script.ts'
import { tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { withinBudget } from '../../../tests/perf.ts'
import { freePort } from '../../../tests/port.ts'
import { HOOK_ABORT_MS } from './script.ts'

const root = tempFolder('cc-hook-perf-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const payload = JSON.stringify({ hook_event_name: 'Stop', session_id: 's-1', cwd: 'C:/x', last_assistant_message: 'FAKE-ASSISTANT-TEXT' })

// The hook budget is 1 s end to end, node start-up included (flow install-claude-hooks, ADR-009, T12.04 AC 9).
describe('hook script timing', () => {
  it('T12.04 script exits within 1 s with no server running', async () => {
    const dataDir = await dataFolder(root, 'no-server', await freePort())
    await withinBudget('hook script, no server', async () => void expect((await runScript(dataDir, payload)).code).toBe(0), 1000, { runs: 9 })
  }, 60_000)

  it('T12.04 script gives up within 1 s on a server that never answers (700 ms abort)', async () => {
    expect(HOOK_ABORT_MS).toBeLessThan(1000)
    const hang = createServer(() => undefined)
    await new Promise<void>((resolve) => hang.listen(0, '127.0.0.1', resolve))
    try {
      const dataDir = await dataFolder(root, 'hang', (hang.address() as { port: number }).port)
      await withinBudget('hook script, server never answers', async () => void expect((await runScript(dataDir, payload)).code).toBe(0), 1000, { runs: 3 })
    } finally {
      hang.closeAllConnections()
      hang.close()
    }
  }, 60_000)
})
