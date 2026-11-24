import { describe, expect, it } from 'vitest'
import { claudeEnv } from './env.ts'

describe('claudeEnv', () => {
  it('T17.05 claudeEnv has no ELECTRON_RUN_AS_NODE and keeps the other variables', () => {
    const base = { ELECTRON_RUN_AS_NODE: '1', electron_run_as_node: '1', CLAUDECODE: '1', ANTHROPIC_API_KEY: 'k', PATH: 'p', CLAUDE_CONFIG_DIR: 'c' }
    expect(claudeEnv(base, 'win32')).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
    expect(claudeEnv(base, 'linux')).toEqual({ electron_run_as_node: '1', PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
  })
})
