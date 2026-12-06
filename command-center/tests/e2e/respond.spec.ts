import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { tempFolder } from '../fixtures/sandbox.ts'

// Respond and the drawer's ways into a conversation (T07.06, T18.03) on the `default` store, with the stub standing in for `claude` (ADR-011)
// and the opener log standing in for the OS (R-Q-3). t-waiting is the question of a v1 desktop conversation that loads as an app session,
// t-needs-input the background one, t-review-1 a desktop conversation in review. No test starts the real Claude or opens the real app.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let argsLog = ''

const DESKTOP = 't-waiting'
const BACKGROUND = 't-needs-input'
const LIVE = 't-working'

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

async function serve(env: Record<string, string> = {}) {
  run = await startFixtureServer('default', undefined, { CC_CLAUDE_ARGS_LOG: argsLog, ...env })
}

async function openBoard(page: Page) {
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.locator(`[data-task-id="${DESKTOP}"]`)).toBeVisible()
}

const card = (page: Page, id: string) => page.locator(`[data-task-id="${id}"]`)
const drawer = (page: Page) => page.getByRole('dialog')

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

test('T18.03 nothing opens the Claude desktop app or a terminal: no Open in Claude, Open a copy or Open in a terminal anywhere in the drawer', async ({ page }) => {
  await serve()
  for (const id of [DESKTOP, LIVE, BACKGROUND, 't-review-1']) {
    await page.goto(`${run.url}/projects/p-playground?task=${id}`)
    await expect(drawer(page)).toBeVisible()
    await expect(drawer(page).getByRole('button', { name: /Open in Claude|Open a copy in Claude|Open in a terminal/ })).toHaveCount(0)
  }
  // The migrated desktop conversation and the ended v1 run both have one way in.
  await page.goto(`${run.url}/projects/p-playground?task=${DESKTOP}`)
  await expect(drawer(page).getByRole('button', { name: 'Open conversation' })).toHaveCount(1)
  await page.goto(`${run.url}/projects/p-playground?task=${BACKGROUND}`)
  await expect(drawer(page).getByRole('button', { name: 'Open conversation' })).toHaveCount(1)
  expect(opened()).toEqual([])
})
