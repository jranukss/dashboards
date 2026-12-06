import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { appendLines, findTranscript, lastEntry, REPLIES, transcriptWriter, workLines } from '../fixtures/claude-lines.mjs'
import { withFixtureEnv } from '../fixtures/sandbox.ts'
import type { FixtureEnv } from '../fixtures/sandbox.ts'
import { freePort } from '../port.ts'
import { project, store, task } from '../store-builders.ts'

// A server of this spec's own (its own data and Claude copies), because it is restarted (R-Q-3).
const appRoot = path.resolve(import.meta.dirname, '../..')
const vite = path.join(appRoot, 'node_modules', 'vite', 'bin', 'vite.js')
const CACHE = '/src/data/cache.ts'
const COMMANDS = '/src/data/commands.ts'

let fixture: FixtureEnv
let server: ChildProcess | undefined
let url = ''
let port = 0

async function start() {
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: appRoot, env: { ...process.env, ...fixture.env, CC_PORT: String(port) }, stdio: 'ignore' })
  await expect.poll(async () => (await fetch(`${url}/api/health`).catch(() => undefined))?.ok, { timeout: 30_000 }).toBe(true)
}

async function stop() {
  const child = server!
  server = undefined
  const exited = new Promise((resolve) => child.once('exit', resolve))
  child.kill()
  await exited
}

// The hook below has its own budget; each test gets the same, because its first page load and a restart of the server are inside the test.
test.beforeEach(() => {
  test.setTimeout(60_000)
})

test.beforeAll(async () => {
  test.setTimeout(60_000)
  fixture = withFixtureEnv(path.join(path.dirname(withFixtureEnv(process.env.CC_E2E_SANDBOX).root), `cc-follow-e2e-${process.pid}`))
  const session = (id: string) => ({ kind: 'app' as const, appSessionId: `s-${id}`, folder: fixture.projectDir, prompt: 'Prompt', startedAt: Date.now() - 600_000, cliSessionId: id })
  mkdirSync(fixture.dataDir, { recursive: true })
  const seeded = store(
    [project('p-follow', { folder: fixture.projectDir })],
    [
      task({ id: 't-working', projectId: 'p-follow', title: 'Wire calendar refresh', status: 'progress', order: 1, session: session('fx-working') }),
      task({ id: 't-waiting', projectId: 'p-follow', title: 'Asked something', status: 'waiting', order: 2, session: session('fx-asked') }),
      task({ id: 't-review', projectId: 'p-follow', title: 'Already in review', status: 'review', order: 1, session: session('fx-finished') }),
    ],
  )
  writeFileSync(path.join(fixture.dataDir, 'cc-store.json'), JSON.stringify(seeded))
  port = await freePort()
  url = `http://127.0.0.1:${port}`
  await start()
})

test.afterAll(async () => {
  if (server) await stop()
  rmSync(fixture.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

/** What Claude would append to a fixture transcript, like `npm run fixture:sim`. */
function sim(id: string, kind: 'work' | 'ask' | 'finish') {
  const file = findTranscript(fixture.claudeHome, id)!
  const last = lastEntry(file)!
  const w = transcriptWriter({ sessionId: last.sessionId as string, cwd: last.cwd as string, entrypoint: last.entrypoint as 'sdk-cli', parentUuid: last.uuid })
  appendLines(file, kind === 'work' ? [...workLines(w, last.cwd as string), w.toolUse('Grep', { pattern: 'refresh', path: last.cwd as string })] : [w.text(REPLIES[kind])])
}

async function openTab(page: Page) {
  await page.goto(url)
  await page.evaluate(async ([cache]) => (await import(/* @vite-ignore */ cache)).cache.connect(), [CACHE])
  await expect.poll(() => page.evaluate(async ([cache]) => (await import(/* @vite-ignore */ cache)).cache.loaded(), [CACHE])).toBe(true)
}

const statusOf = (page: Page, id: string) => page.evaluate(async ([cache, taskId]) => (await import(/* @vite-ignore */ cache)).cache.task(taskId)?.status ?? null, [CACHE, id])
const stateOf = async (id: string) => (await (await fetch(`${url}/api/state`)).json()).store.tasks.find((t: { id: string }) => t.id === id)
const send = (page: Page, command: object) => page.evaluate(async ([commands, body]) => (await import(/* @vite-ignore */ commands)).send(body), [COMMANDS, command] as const)

test.describe.configure({ mode: 'serial' })

test('T07.03 finished turn moves to the top of In review within 3 s, no reload', async ({ page }) => {
  await openTab(page)
  expect(await statusOf(page, 't-working')).toBe('progress')
  sim('fx-working', 'finish')
  await expect.poll(() => statusOf(page, 't-working'), { timeout: 4000 }).toBe('review')
  const moved = await stateOf('t-working')
  const other = await stateOf('t-review')
  expect(moved.order).toBeLessThan(other.order)
  expect(moved.session.finalText).toBe(REPLIES.finish)
  expect(moved.history.at(-1).text).toBe('Moved to In review by Claude')
})

test('T07.03 a card dragged back to Pending stays there, and moves again on new activity', async ({ page }) => {
  await openTab(page)
  const reply = await send(page, { type: 'task.move', payload: { id: 't-working', status: 'pending' }, expect: { status: 'review' } })
  expect(reply.kind).not.toBe('conflict')
  await page.waitForTimeout(7000)
  expect(await statusOf(page, 't-working')).toBe('pending')
  // The transcript's time is the file's modified time, which must be later than the move.
  sim('fx-working', 'work')
  await expect.poll(() => statusOf(page, 't-working'), { timeout: 4000 }).toBe('progress')
})

test('T07.03 restart the server, still followed', async ({ page }) => {
  await stop()
  await start()
  await openTab(page)
  expect(await statusOf(page, 't-working')).toBe('progress')
  sim('fx-working', 'ask')
  await expect.poll(() => statusOf(page, 't-working'), { timeout: 4000 }).toBe('waiting')
  expect((await stateOf('t-working')).session.question).toBe(REPLIES.ask)
})
