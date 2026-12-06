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
const LIVE = 't-working'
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

test('T18.01 Respond on a v1 conversation that waits continues it in chat: the drawer offers Respond, which opens its session page', async ({ page }) => {
  await serve()
  await openBoard(page)
  const before = await taskOf(BACKGROUND)
  await card(page, BACKGROUND).getByRole('button', { name: /^Respond/ }).click()
  const respond = drawer(page).getByRole('button', { name: 'Respond' })
  await expect(respond).toBeFocused()
  await expect(drawer(page).getByLabel('The question')).toContainText('The retry policy is not written down anywhere')
  await expect(drawer(page).getByRole('textbox', { name: 'Your answer' })).toHaveCount(0)

  await respond.click()
  await expect(page).toHaveURL(`${run.url}/sessions/s-${BACKGROUND}`)
  const task = await taskOf(BACKGROUND)
  expect(task.session).toMatchObject({ kind: 'app', appSessionId: `s-${BACKGROUND}`, cliSessionId: before.session!.cliSessionId, question: before.session!.question })
  expect((await run.state()).sessions.find((x) => x.id === `s-${BACKGROUND}`)).toMatchObject({ claudeSessionId: before.session!.cliSessionId, owner: { kind: 'task', taskId: BACKGROUND }, state: 'waiting' })
  // Nothing started a `claude -p`, and nothing opened the desktop app.
  expect(claudeCalls()).toEqual([])
  expect(opened()).toEqual([])
})

test('T07.06 the terminal setting resumes a live v1 run in a terminal; a desktop session still opens the app', async ({ page }) => {
  await serve()
  await useTerminal()
  await page.goto(`${run.url}/projects/p-playground?task=${LIVE}`)
  await drawer(page).getByRole('button', { name: 'Open in a terminal' }).click()
  await expect.poll(opened).toEqual([expect.objectContaining({ target: 'terminal', argv: expect.arrayContaining(['--resume', 'fx-working']) })])
  expect(claudeCalls()).toEqual([])

  await page.goto(`${run.url}/projects/p-playground?task=t-review-1`)
  await expect(drawer(page).getByRole('button', { name: 'Open in a terminal' })).toHaveCount(0)
  await drawer(page).getByRole('button', { name: 'Open in Claude' }).click()
  await expect.poll(() => opened().length).toBe(2)
  expect(opened()[1]).toMatchObject({ target: expect.stringContaining('claude://claude.ai/epitaxy/local_c51e9a08') })
})

test('T07.06 with no claude: handler the terminal opens instead and a toast says so', async ({ page }) => {
  await serve({ CC_CLAUDE_HANDLER: 'absent' })
  await page.goto(`${run.url}/projects/p-playground?task=${LIVE}`)
  await drawer(page).getByRole('button', { name: 'Open a copy in Claude' }).click()
  await expect(page.locator('.cc-toast-region')).toContainText("Opened in a terminal because Claude desktop didn't respond")
  expect(opened()).toEqual([expect.objectContaining({ target: 'terminal', argv: expect.arrayContaining(['--resume', 'fx-working']) })])
})

test('T07.06 the footer says Open in Claude for a desktop session; a live v1 run has Open a copy in Claude, an ended one Open conversation, never twice', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=${DESKTOP}`)
  await expect(drawer(page).getByRole('button', { name: 'Respond' })).toBeVisible()
  await expect(drawer(page).getByRole('button', { name: 'Open in Claude' })).toHaveCount(1)
  await drawer(page).getByRole('button', { name: 'Open in Claude' }).click()
  await expect.poll(opened).toEqual([expect.objectContaining({ target: EPITAXY })])

  await page.goto(`${run.url}/projects/p-playground?task=${LIVE}`)
  await expect(drawer(page).getByRole('button', { name: 'Open a copy in Claude' })).toHaveCount(1)
  await expect(drawer(page).getByRole('button', { name: 'Open in Claude' })).toHaveCount(0)

  await page.goto(`${run.url}/projects/p-playground?task=${BACKGROUND}`)
  await expect(drawer(page).getByRole('button', { name: 'Open conversation' })).toHaveCount(1)
  await expect(drawer(page).getByRole('button', { name: 'Open a copy in Claude' })).toHaveCount(0)
})
