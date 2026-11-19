import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { query } from '@anthropic-ai/claude-agent-sdk'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { describe, expect, it } from 'vitest'
import { claudeBin } from '../../host/locate.ts'
import { isAlive } from '../../host/processes.ts'
import { createClaudeSpawner } from './spawn.ts'

/**
 * Opt-in (CC_REAL_CLAUDE=1, not part of `npm run verify`): the installed `claude` is started by the pinned SDK through
 * our spawner and answers its initialize step. No user message is sent, so it costs no tokens; nothing is persisted.
 */
describe.skipIf(process.env.CC_REAL_CLAUDE !== '1')('real claude through our spawner', () => {
  it('T15.02 real claude starts through our spawner and answers init; stop leaves no process (AC 7)', async () => {
    const bin = claudeBin()
    expect(bin.found).toBe(true)
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'cc-real-'))
    try {
      const spawner = createClaudeSpawner({ exe: bin.path })
      // No user message is ever sent: the iterator never produces one.
      const input: AsyncIterable<SDKUserMessage> = { [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => {}) }) }
      const q = query({
        prompt: input,
        options: { cwd, pathToClaudeCodeExecutable: bin.path, spawnClaudeCodeProcess: spawner.spawn, persistSession: false, settingSources: [] },
      })
      const init = await q.initializationResult()
      expect(init.commands.length).toBeGreaterThan(0)
      const pid = spawner.pid!
      expect(isAlive(pid)).toBe(true)
      await expect(spawner.stop()).resolves.toBe(true)
      for (let i = 0; i < 40 && isAlive(pid); i++) await new Promise((r) => setTimeout(r, 100))
      expect(isAlive(pid)).toBe(false)
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  }, 60_000)
})
