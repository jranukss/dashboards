import { rmSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { withinBudget } from '../../tests/perf.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { printJson } from './cli.ts'

const home = tempFolder('cc-cli-perf-home-')
const dataDir = tempFolder('cc-cli-perf-data-')
const cwd = tempFolder('cc-cli-perf-cwd-')
afterAll(() => {
  for (const dir of [home, dataDir, cwd]) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('printJson timing', () => {
  it('T01.08 gives up on a hung claude within 2 s of a 500 ms timeout', async () => {
    const hung = () =>
      expect(
        printJson({ cwd, prompt: '#scenario:slow', preset: 'lean', systemPrompt: 'Be brief', timeoutMs: 500, kind: 'test' }, { bin: STUB_CLAUDE, dataDir, env: { ...process.env, CC_CLAUDE_HOME: home } }),
      ).rejects.toThrow(/within 0\.5 s/)
    await withinBudget('printJson gives up on a hung claude', hung, 2000, { runs: 3 })
  }, 30_000)
})
