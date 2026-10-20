import { mkdirSync, mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Environment for a server under test that keeps it away from Juan's real data and Claude folders
 * (R-Q-3): `CC_DATA` in a temp folder, and the home and app-data folders pointing at an empty temp
 * folder, so nothing under ~/.claude or %APPDATA%\Claude is read. One sandbox per run: its path is
 * written back to `CC_E2E_SANDBOX` so Playwright's workers, which load the config again, reuse it.
 */
export function isolatedEnv(): Record<string, string> {
  const sandbox = process.env.CC_E2E_SANDBOX || mkdtempSync(path.join(os.tmpdir(), 'cc-e2e-'))
  process.env.CC_E2E_SANDBOX = sandbox
  const home = path.join(sandbox, 'home')
  const data = path.join(sandbox, 'data')
  mkdirSync(home, { recursive: true })
  mkdirSync(data, { recursive: true })
  return { CC_DATA: data, USERPROFILE: home, HOME: home, APPDATA: home, LOCALAPPDATA: home }
}
