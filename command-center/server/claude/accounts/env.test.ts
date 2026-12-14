import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeEnv } from '../sdk/env.ts'
import { accountEnv } from './env.ts'
import { accountHome } from './homes.ts'

const dataDir = path.join('data dir', 'cc')
const settings = { claudeAccounts: [{ id: 'acc-work0001', label: 'Work', addedAt: 1, signedIn: 'yes' as const }] }
const home = accountHome(dataDir, 'acc-work0001')

describe('accountEnv (T21.03)', () => {
  it('T21.03 System default leaves env untouched, inherited or not (AC 8)', () => {
    const inherited = { PATH: 'p', CLAUDE_CONFIG_DIR: 'C:\\x' }
    expect(accountEnv(inherited, 'system', { dataDir, settings })).toBe(inherited)
    expect(accountEnv(inherited, 'system', { dataDir, settings })).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: 'C:\\x' })
    const none = { PATH: 'p' }
    expect(accountEnv(none, 'system', { dataDir, settings })).toBe(none)
    expect(accountEnv(none, 'system', { dataDir, settings })).not.toHaveProperty('CLAUDE_CONFIG_DIR')
  })

  it('T21.03 an account sets CLAUDE_CONFIG_DIR to its home and changes nothing else (AC 1)', () => {
    const base = { PATH: 'p' }
    expect(accountEnv(base, 'acc-work0001', { dataDir, settings, platform: 'linux' })).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: home })
    expect(base).toEqual({ PATH: 'p' })
  })

  it('T21.03 an account sets CLAUDE_CONFIG_DIR in the right case on win32, replacing an inherited spelling', () => {
    const out = accountEnv({ Path: 'p', Claude_Config_Dir: 'C:\\x', CLAUDE_CONFIG_DIR: 'C:\\y' }, 'acc-work0001', { dataDir, settings, platform: 'win32' })
    expect(out).toEqual({ Path: 'p', Claude_Config_Dir: home })
  })

  it('T21.03 on Linux an inherited CLAUDE_CONFIG_DIR is replaced and another case is a different variable', () => {
    const out = accountEnv({ CLAUDE_CONFIG_DIR: 'C:\\x', claude_config_dir: 'z' }, 'acc-work0001', { dataDir, settings, platform: 'linux' })
    expect(out).toEqual({ CLAUDE_CONFIG_DIR: home, claude_config_dir: 'z' })
  })

  it('T21.03 an id that is neither System default nor an account of the settings throws', () => {
    expect(() => accountEnv({}, 'acc-gone0001', { dataDir, settings })).toThrow('Unknown Claude account')
    expect(() => accountEnv({}, '..', { dataDir, settings: { claudeAccounts: [{ id: '..', label: 'x', addedAt: 1, signedIn: 'yes' }] } })).toThrow('Invalid Claude account id')
  })

  it('T21.03 ANTHROPIC_API_KEY and ANTHROPIC_AUTH_TOKEN are still stripped for an account (AC 9)', () => {
    const out = accountEnv(claudeEnv({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 't', CLAUDECODE: '1', PATH: 'p' }, 'linux'), 'acc-work0001', { dataDir, settings, platform: 'linux' })
    expect(out).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: home })
  })
})
