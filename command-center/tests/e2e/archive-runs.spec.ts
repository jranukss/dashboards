import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { tempFolder } from '../fixtures/sandbox.ts'

// Archiving and deleting stop background runs (T07.09) on the `default` store, with the stub standing in for `claude` (ADR-011).
// Playground has one desktop conversation (t-waiting); Fix login copy gets the
// background run. Every test starts its own server, because starting a run writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let argsLog = ''

const ID = 't-login-copy'
const STOPPED = 'Stopped when the project was archived'

test.beforeEach(async () => {
  test.setTimeout(120_000)
  argsLog = path.join(tempFolder('cc-archive-runs-'), 'args.log')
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
const taskOf = async (id = ID) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const projectOf = async () => (await run.state()).projects.find((p) => p.id === 'p-playground')!
const startCalls = () => readFileSync(argsLog, 'utf8').split('\n').filter(Boolean).length
const openerCalls = () => {
  const log = run.openerLog()
  return log && existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []
}
const toasts = (page: Page) => page.locator('.cc-toast-region')

async function post(route: string, body: unknown) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

/** The server, and a slow background run on Fix login copy that is alive. */
async function withRun(id = ID): Promise<number> {
  run = await startFixtureServer('default', undefined, { CC_CLAUDE_ARGS_LOG: argsLog })
  expect((await post('/api/claude/start', { taskId: id, mode: 'background', prompt: 'Go #scenario:slow' })).status).toBe(200)
  const { pid } = (await taskOf(id)).session!
  expect(alive(pid!)).toBe(true)
  return pid!
}

async function openArchiveDialog(page: Page) {
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeEnabled()
  await page.getByRole('button', { name: 'Archive project' }).click()
  return page.getByRole('dialog', { name: 'Archive Playground?' })
}

async function openDeleteDialog(page: Page) {
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Delete project' }).click()
  return page.getByRole('alertdialog')
}

test('T07.09 archive stops the background run, desktop untouched', async ({ page }) => {
  const pid = await withRun()
  const dialog = await openArchiveDialog(page)
  await expect(dialog.getByText('1 background run stops now; its conversation is kept.')).toBeVisible()
  await expect(dialog.getByText('1 conversation in the Claude desktop app keeps running there.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(toasts(page)).toContainText('Archived Playground')

  await expect.poll(() => alive(pid)).toBe(false)
  // The desktop conversations were sent nothing and the desktop app was not opened.
  expect(openerCalls()).toEqual([])
  expect(startCalls()).toBe(1)
})

test('T07.09 the stopped task waits on the archived board with no pulse or Respond, and counts nowhere', async ({ page }) => {
  const pid = await withRun()
  const dialog = await openArchiveDialog(page)
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(() => alive(pid)).toBe(false)
  await expect(page).toHaveURL(`${run.url}/`)

  await page.goto(`${run.url}/projects/p-playground`)
  const card = page.locator(`[data-task-id="${ID}"]`)
  await expect(page.getByRole('region', { name: /^Waiting for you/ }).locator(`[data-task-id="${ID}"]`)).toBeVisible()
  await expect(card).toContainText(STOPPED)
  await expect(card).not.toContainText('Respond')
  await expect(card.getByRole('button', { name: /Respond/ })).toHaveCount(0)
  await expect(card.locator('.cc-task__live--waiting, .cc-pulse, [data-pulse]')).toHaveCount(0)
  await expect(page.getByText(/1 background run was stopped; its conversation is kept\./)).toBeVisible()
  expect(await taskOf()).toMatchObject({ status: 'waiting', session: { stopped: { by: 'archive' } } })

  // Home no longer carries the project, so the stopped task is not in any count there.
  await page.goto(`${run.url}/`)
  await expect(page.getByRole('main')).not.toContainText('Fix login copy')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ })).toHaveCount(0)
})

test('T07.09 unarchive keeps the task in Waiting with Respond to continue', async ({ page }) => {
  const pid = await withRun()
  const dialog = await openArchiveDialog(page)
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(() => alive(pid)).toBe(false)
  await toasts(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)

  const card = page.getByRole('region', { name: /^Waiting for you/ }).locator(`[data-task-id="${ID}"]`)
  await expect(card).toContainText(`${STOPPED}. Respond to continue.`)
  expect((await taskOf()).status).toBe('waiting')
  expect(startCalls()).toBe(1)
  expect(alive(pid)).toBe(false)
})

test('T07.09 delete stops the background run, and Undo starts nothing', async ({ page }) => {
  const pid = await withRun()
  const dialog = await openDeleteDialog(page)
  await expect(dialog.getByText(/1 background run stops\./)).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  await expect.poll(() => alive(pid)).toBe(false)

  await toasts(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)
  await expect(page.locator(`[data-task-id="${ID}"]`)).toContainText('Stopped when the project was deleted. Respond to continue.')
  expect(startCalls()).toBe(1)
  expect(openerCalls()).toEqual([])
  expect((await taskOf()).session).toMatchObject({ stopped: { by: 'delete' } })
  expect((await taskOf()).session!.pid).toBeUndefined()
})

test.describe('Cancel and Escape stop nothing', () => {
  test('T07.09 Archive dialog', async ({ page }) => {
    const pid = await withRun()
    const dialog = await openArchiveDialog(page)
    await expect(dialog.getByText('1 background run stops now; its conversation is kept.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Archive project' }).click()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(alive(pid)).toBe(true)
    expect((await projectOf()).closedAt).toBeUndefined()
  })

  test('T07.09 Delete dialog', async ({ page }) => {
    const pid = await withRun()
    const dialog = await openDeleteDialog(page)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Delete project' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(alive(pid)).toBe(true)
    expect((await taskOf()).session!.stopped).toBeUndefined()
  })
})
