import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, vi } from 'vitest'

/**
 * Node unit tests start servers whose machine report reads the Claude folders (T01.04). Point the
 * home, app-data and Claude locations at an empty temp folder so no test reads Juan's real
 * ~/.claude or %APPDATA%\Claude (R-Q-3). Tests that need fixtures pass their own env.
 */
let sandbox = ''
beforeAll(() => {
  sandbox = mkdtempSync(path.join(os.tmpdir(), 'cc-unit-'))
  for (const name of ['USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'CC_CLAUDE_HOME', 'CC_CLAUDE_DESKTOP']) vi.stubEnv(name, sandbox)
  vi.stubEnv('CLAUDE_CONFIG_DIR', '')
})
afterAll(() => {
  vi.unstubAllEnvs()
  rmSync(sandbox, { recursive: true, force: true })
})
