import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { tempFolder } from '../fixtures/sandbox.ts'

// Respond, the reply box and Open in Claude (T07.06) on the `default` store, with the stub standing in for `claude` (ADR-011) and the
// opener log standing in for the OS (R-Q-3). t-waiting is the desktop question, t-needs-input the background one, t-review-1 a desktop
// conversation in review. No test starts the real Claude or opens the real app.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let argsLog = ''

const DESKTOP = 't-waiting'
const BACKGROUND = 't-needs-input'
const EPITAXY = 'claude://claude.ai/epitaxy/local_8e2d6b14-5c7a-4f90-b3e8-1a4c9f6d7e25'

test.beforeEach(() => {
  test.setTimeout(120_000)
  argsLog = path.join(tempFolder('cc-respond-'), 'args.log')
  writeFileSync(argsLog, '')
})
test.afterEach(async () => {
  // A run a failed test left alive must not outlive it.
  for (const task of (await run?.state().catch(() => undefined))?.tasks ?? []) {
    if (task.session?.pid !== undefined && alive(task.session.pid)) process.kill(task.session.pid)
  }
  await run?.stop().catch(() => {})
})

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const lines = (file: string) => (file && existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [])
const opened = () => lines(run.openerLog())
const claudeCalls = () => lines(argsLog) as unknown as { args: string[]; cwd: string }[]

async function post(route: string, body: unknown) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

async function serve(env: Record<string, string> = {}) {
  run = await startFixtureServer('default', undefined, { CC_CLAUDE_ARGS_LOG: argsLog, ...env })
}

async function openBoard(page: Page) {
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.locator(`[data-task-id="${DESKTOP}"]`)).toBeVisible()
}

const card = (page: Page, id: string) => page.locator(`[data-task-id="${id}"]`)
const drawer = (page: Page) => page.getByRole('dialog')

/** The box unmounts when the task goes to In progress: focus must stay in the open drawer, never fall to the page (QA07.06-01). */
const focusStaysInDrawer = (page: Page) => expect.poll(() => page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null && document.activeElement !== document.body)).toBe(true)

/** Settings → Opening things = a terminal, through the command Settings itself sends. */
async function useTerminal() {
  const reply = await post('/api/commands', { type: 'settings.patch', payload: { set: { openIn: 'terminal' } }, expect: { openIn: 'desktop' } })
  expect(reply.status).toBe(200)
}

test('T07.06 desktop Respond opens the epitaxy link and starts no process', async ({ page }) => {
  await serve()
  await openBoard(page)
  await card(page, DESKTOP).getByRole('button', { name: /^Respond/ }).click()
  await expect.poll(opened).toEqual([expect.objectContaining({ target: EPITAXY })])
  expect(claudeCalls()).toEqual([])
  // The desktop app is the place to answer, so the drawer stays closed.
  await expect(drawer(page)).toHaveCount(0)
})

test('T07.06 a background reply resumes the same session in the same folder and returns the task to In progress', async ({ page }) => {
  await serve()
  await openBoard(page)
  const before = await taskOf(BACKGROUND)
  await card(page, BACKGROUND).getByRole('button', { name: /^Respond/ }).click()
  const box = drawer(page).getByRole('textbox', { name: 'Your answer' })
  await expect(box).toBeFocused()
  await expect(drawer(page).getByLabel('The question')).toContainText('The retry policy is not written down anywhere')
  await expect(drawer(page).getByRole('button', { name: 'Send reply' })).toBeDisabled()

  await box.fill('use exponential')
  await box.press('Shift+Enter')
  await box.pressSequentially('backoff #scenario:slow')
  await box.press('Enter')

  await expect(page.locator('.cc-toast-region')).toContainText('Reply sent. Claude is working again.')
  await expect.poll(async () => (await taskOf(BACKGROUND)).status).toBe('progress')
  const task = await taskOf(BACKGROUND)
  expect(task.session).toMatchObject({ cliSessionId: before.session!.cliSessionId, pid: expect.any(Number) })
  expect(task.session!.stopped).toBeUndefined()
  const [call] = claudeCalls()
  expect(call!.args[call!.args.indexOf('--resume') + 1]).toBe(before.session!.cliSessionId)
  expect(path.resolve(call!.cwd)).toBe(path.resolve(before.session!.folder))
  // The box is gone with the question: the task is working again.
  await expect(drawer(page).getByRole('textbox', { name: 'Your answer' })).toHaveCount(0)
  await focusStaysInDrawer(page)
  await expect(page.getByRole('region', { name: /^In progress/ }).locator(`[data-task-id="${BACKGROUND}"]`)).toBeVisible()
})

test('T07.06 a reply that fails keeps the text and shows the reason', async ({ page }) => {
  // The stub's start-up can take longer than the product's 1.5 s wait for an early failure on a loaded machine: give it 30 s here.
  await serve({ CC_REPLY_GRACE_MS: '30000' })
  await openBoard(page)
  await card(page, BACKGROUND).getByRole('button', { name: /^Respond/ }).click()
  const box = drawer(page).getByRole('textbox', { name: 'Your answer' })
  await box.fill('please #scenario:error')
  await drawer(page).getByRole('button', { name: 'Send reply' }).click()
  await expect(drawer(page).getByRole('alert')).toContainText('The stub was asked to fail')
  await expect(page.locator('.cc-toast-region')).toContainText("Couldn't send your reply: The stub was asked to fail")
  await expect(box).toHaveValue('please #scenario:error')
  expect((await taskOf(BACKGROUND)).status).toBe('waiting')
})

test('T07.06 the terminal setting resumes a background session in a terminal; a desktop session still opens the app', async ({ page }) => {
  await serve()
  await useTerminal()
  await page.goto(`${run.url}/projects/p-playground?task=${BACKGROUND}`)
  await drawer(page).getByRole('button', { name: 'Open in a terminal' }).click()
  await expect.poll(opened).toEqual([expect.objectContaining({ target: 'terminal', argv: expect.arrayContaining(['--resume', 'fx-needs-input']) })])
  expect(claudeCalls()).toEqual([])

  await page.goto(`${run.url}/projects/p-playground?task=t-review-1`)
  await expect(drawer(page).getByRole('button', { name: 'Open in a terminal' })).toHaveCount(0)
  await drawer(page).getByRole('button', { name: 'Open in Claude' }).click()
  await expect.poll(() => opened().length).toBe(2)
  expect(opened()[1]).toMatchObject({ target: expect.stringContaining('claude://claude.ai/epitaxy/local_c51e9a08') })
})

test('T07.06 with no claude: handler the terminal opens instead and a toast says so', async ({ page }) => {
  await serve({ CC_CLAUDE_HANDLER: 'absent' })
  await page.goto(`${run.url}/projects/p-playground?task=${BACKGROUND}`)
  await drawer(page).getByRole('button', { name: 'Open a copy in Claude' }).click()
  await expect(page.locator('.cc-toast-region')).toContainText("Opened in a terminal because Claude desktop didn't respond")
  expect(opened()).toEqual([expect.objectContaining({ target: 'terminal', argv: expect.arrayContaining(['--resume', 'fx-needs-input']) })])
})

test('T07.06 the footer says Open in Claude for a desktop session and Open a copy in Claude for a background one, never twice', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=${DESKTOP}`)
  await expect(drawer(page).getByRole('button', { name: 'Respond' })).toBeVisible()
  await expect(drawer(page).getByRole('button', { name: 'Open in Claude' })).toHaveCount(1)
  await drawer(page).getByRole('button', { name: 'Open in Claude' }).click()
  await expect.poll(opened).toEqual([expect.objectContaining({ target: EPITAXY })])

  await page.goto(`${run.url}/projects/p-playground?task=${BACKGROUND}`)
  await expect(drawer(page).getByRole('button', { name: 'Open a copy in Claude' })).toHaveCount(1)
  await expect(drawer(page).getByRole('button', { name: 'Open in Claude' })).toHaveCount(0)
})

test('T07.06 a run Stop ended, and one archiving stopped, resume with a reply that clears `stopped`', async ({ page }) => {
  await serve()
  expect((await post('/api/claude/start', { taskId: 't-login-copy', mode: 'background', prompt: 'Go #scenario:slow' })).status).toBe(200)
  const first = (await taskOf('t-login-copy')).session!
  expect((await post('/api/claude/stop', { taskId: 't-login-copy' })).status).toBe(200)
  await expect.poll(() => alive(first.pid!)).toBe(false)
  expect((await taskOf('t-login-copy')).session!.stopped).toMatchObject({ by: 'you' })

  await page.goto(`${run.url}/projects/p-playground`)
  await card(page, 't-login-copy').getByRole('button', { name: /^Respond/ }).click()
  const answer = drawer(page).getByRole('textbox', { name: 'Your answer' })
  await answer.fill('go on #scenario:slow')
  await answer.press('Enter')
  await expect.poll(async () => (await taskOf('t-login-copy')).session!.stopped).toBeUndefined()
  await expect(answer).toHaveCount(0)
  await focusStaysInDrawer(page)
  const resumed = await taskOf('t-login-copy')
  expect(resumed.status).toBe('progress')
  expect(resumed.session!.pid).not.toBe(first.pid)
  expect(alive(resumed.session!.pid!)).toBe(true)
  const calls = claudeCalls()
  expect(calls[1]!.args[calls[1]!.args.indexOf('--resume') + 1]).toBe(first.cliSessionId)

  // Archiving stops it again; after Undo the same card says Respond to continue and resumes.
  await drawer(page).getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Archive project' }).click()
  await page.getByRole('dialog', { name: 'Archive Playground?' }).getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(() => alive(resumed.session!.pid!)).toBe(false)
  await page.locator('.cc-toast-region').getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)
  await expect(card(page, 't-login-copy')).toContainText('Stopped when the project was archived. Respond to continue.')
  await card(page, 't-login-copy').getByRole('button', { name: /^Respond/ }).click()
  await drawer(page).getByRole('textbox', { name: 'Your answer' }).fill('again #scenario:slow')
  await drawer(page).getByRole('button', { name: 'Send reply' }).click()
  await expect.poll(async () => (await taskOf('t-login-copy')).session!.stopped).toBeUndefined()
  await expect.poll(async () => (await taskOf('t-login-copy')).status).toBe('progress')
})

test('T07.06 a second reply while the process is alive is refused with 409 (negative)', async () => {
  await serve()
  expect((await post('/api/claude/start', { taskId: 't-login-copy', mode: 'background', prompt: 'Go #scenario:slow' })).status).toBe(200)
  const reply = await post('/api/claude/reply', { taskId: 't-login-copy', text: 'hi' })
  expect(reply.status).toBe(409)
  await expect.poll(() => claudeCalls().length).toBe(1)
})
