import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { writeSupport } from '../../server/claude/hooks/install.ts'
import { startFixtureServer } from '../fixture-server.ts'

// Claude Code hooks (T12.04) on the `default` store, with fixture Claude folders (R-Q-3) and the real hook script run as Claude runs it.
// Nothing here touches ~/.claude. A hook event no longer links anything: the desktop hand-off is gone (T18.03).
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const port = () => Number(new URL(run.url).port)
/** A path the fixture server printed at start, by its label. */
const where = (label: string) => new RegExp(`${label}\\s+(.+)`).exec(run.out())![1].trim().split('  (')[0]!

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

/**
 * Installs the script and its secret into the server's data folder, as the installer would. A first start installs the hooks itself
 * (Q-042) and makes the secret if none is there: wait for that to finish, or it can replace the secret the test has just read.
 */
async function installScript() {
  const dataDir = where('Data folder \\(CC_DATA\\)')
  await expect.poll(async () => (await run.state()).meta.hooks?.state).toBe('installed')
  await writeSupport(dataDir, port())
  return dataDir
}

test('T12.04 a request without the token is refused, with the token it is accepted (AC 2)', async () => {
  const dataDir = await installScript()
  const post = (headers: Record<string, string>) => fetch(`${run.url}/api/hooks`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ hook_event_name: 'Stop', session_id: 's-1' }) })
  expect((await post({})).status).toBe(403)
  const { token } = JSON.parse(readFileSync(path.join(dataDir, 'hooks', 'config.json'), 'utf8')) as { token: string }
  expect((await post({ 'x-cc-hook-token': token })).status).toBe(204)
})
