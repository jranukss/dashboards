import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { scriptFile, writeSupport } from '../../server/claude/hooks/install.ts'
import { startFixtureServer } from '../fixture-server.ts'

// Claude Code hooks (T12.04) on the `default` store, with fixture Claude folders (R-Q-3) and the real hook script run as Claude runs it.
// The desktop app is played by the test: it writes the record it would. Nothing here touches ~/.claude.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const SESSION = 'fx-hooked-1'
const port = () => Number(new URL(run.url).port)
/** A path the fixture server printed at start, by its label. */
const where = (label: string) => new RegExp(`${label}\\s+(.+)`).exec(run.out())![1].trim().split('  (')[0]!
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

/** A desktop launch of the Playground task, made through the old route (the UI starts app sessions now, T16.04): pending until a session shows up. */
async function pressStart(page: Page) {
  await page.goto(`${run.url}/projects/p-playground`)
  const made = await page.request.post(`${run.url}/api/claude/start`, { headers: { origin: run.url }, data: { taskId: 't-onboarding', mode: 'desktop' } })
  expect(made.status()).toBe(200)
  await expect.poll(async () => (await taskOf('t-onboarding')).session?.launch).toBeTruthy()
}

/** What Claude desktop writes when the session starts: its record, for the CLI session id. */
function writeRecord(cliSessionId: string, cwd: string) {
  const records = path.join(where('Desktop app data \\(CC_CLAUDE_DESKTOP\\)'), 'claude-code-sessions', 'a1', 'o1')
  mkdirSync(records, { recursive: true })
  const desktopId = 'local_000000b1-0000-4000-8000-000000000000'
  writeFileSync(path.join(records, `${desktopId}.json`), JSON.stringify({ sessionId: desktopId, cliSessionId, cwd, createdAt: Date.now(), title: 'Started in desktop' }))
  // A folder's listing is cached by its modified time, which Windows can leave unchanged for a moment.
  const bumped = new Date(Date.now() + 2000)
  utimesSync(records, bumped, bumped)
}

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

/** Runs the script as Claude does: node, the script, the marker, the payload on stdin. */
function fire(dataDir: string, payload: object) {
  const done = spawnSync(process.execPath, [scriptFile(dataDir), '--command-center-hook'], { input: JSON.stringify(payload), encoding: 'utf8', timeout: 5000 })
  expect(done).toMatchObject({ status: 0, stdout: '', stderr: '' })
}

test('T12.04 SessionStart links a pending launch before the next poll (AC 3)', async ({ page }) => {
  const dataDir = await installScript()
  await pressStart(page)
  const folder = where('Sandbox project')
  writeRecord(SESSION, folder)
  // Claude reports its own cwd in whatever spelling it has: here upper case with forward slashes.
  fire(dataDir, { hook_event_name: 'SessionStart', session_id: SESSION, cwd: folder.toUpperCase().replaceAll('\\', '/'), source: 'startup', prompt: 'FAKE-PROMPT-TEXT' })
  // A smoke check: the 1.2 s window against a 3 s poll can also pass on a lucky poll. The real proof that the event, not the poll, links
  // the task is the follower unit test with the follower not started (follower.test.ts, T12.04).
  await expect.poll(async () => (await taskOf('t-onboarding')).session?.cliSessionId, { timeout: 1200 }).toBe(SESSION)
  const session = (await taskOf('t-onboarding')).session!
  expect(session).toMatchObject({ cliSessionId: SESSION, desktopSessionId: expect.stringMatching(/^local_/) })
  expect(session.launch).toBeUndefined()
})

test('T12.04 a first event of type Stop links through its record, a terminal session in the folder never does (AC 7)', async ({ page }) => {
  const dataDir = await installScript()
  await pressStart(page)
  const folder = where('Sandbox project')
  // Juan's terminal: a session in the same folder with no desktop record.
  fire(dataDir, { hook_event_name: 'SessionStart', session_id: 'terminal-session', cwd: folder })
  writeRecord(SESSION, folder)
  fire(dataDir, { hook_event_name: 'Stop', session_id: SESSION, cwd: folder, last_assistant_message: 'FAKE-ASSISTANT-TEXT' })
  // The terminal session came first and sits in the same folder, yet the task is linked to the session that has a record.
  await expect.poll(async () => (await taskOf('t-onboarding')).session?.cliSessionId, { timeout: 1200 }).toBe(SESSION)
  expect((await taskOf('t-onboarding')).session?.launch).toBeUndefined()
})

test('T12.04 a request without the token is refused, with the token it is accepted (AC 2)', async () => {
  const dataDir = await installScript()
  const post = (headers: Record<string, string>) => fetch(`${run.url}/api/hooks`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ hook_event_name: 'Stop', session_id: 's-1' }) })
  expect((await post({})).status).toBe(403)
  const { token } = JSON.parse(readFileSync(path.join(dataDir, 'hooks', 'config.json'), 'utf8')) as { token: string }
  expect((await post({ 'x-cc-hook-token': token })).status).toBe(204)
})

test('T12.04 hooks disabled, polling still updates within 3 s (AC 4)', async ({ page }) => {
  // No script and no secret in the data folder: the endpoint refuses, and nothing depends on it.
  const refused = await fetch(`${run.url}/api/hooks`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cc-hook-token': 'a'.repeat(64) }, body: JSON.stringify({ hook_event_name: 'Stop', session_id: 's-1' }) })
  expect(refused.status).toBe(403)
  await pressStart(page)
  writeRecord(SESSION, where('Sandbox project'))
  await expect.poll(async () => (await taskOf('t-onboarding')).session?.cliSessionId, { timeout: 4500 }).toBe(SESSION)
})
