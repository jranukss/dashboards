import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// Archiving and deleting stop a task's background session (T07.09, T18.01) on the `default` store, with the fake SDK standing in for `claude`.
// Playground has one v1 desktop conversation (t-waiting), which loads as an app session; Fix login copy gets the session. Every test starts its own server, because starting
// a session writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const ID = 't-login-copy'
const STOPPED = 'Stopped when the project was archived'

test.beforeEach(() => test.setTimeout(120_000))
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const taskOf = async (id = ID) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const projectOf = async () => (await run.state()).projects.find((p) => p.id === 'p-playground')!
/** The state of a session, wherever it is held: the board's list, or a pending delete's. */
const stateOf = async (id: string) => {
  const data = await run.state()
  return [...data.sessions, ...data.pendingDeletes.flatMap((d) => d.sessions ?? [])].find((x) => x.id === id)?.state
}
const openerCalls = () => {
  const log = run.openerLog()
  return log && existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []
}
const toasts = (page: Page) => page.locator('.cc-toast-region')

async function post(route: string, body: unknown) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

/** The server, and a slow background session on Fix login copy that is working. */
async function withRun(id = ID): Promise<string> {
  run = await startFixtureServer('default')
  const made = await post('/api/sessions', { owner: { kind: 'task', taskId: id }, prompt: 'Go #scenario:slow', permissionMode: 'acceptEdits', view: 'chat' })
  expect(made.status).toBe(201)
  const { sessionId } = (await made.json()) as { sessionId: string }
  await expect.poll(() => stateOf(sessionId)).toBe('working')
  return sessionId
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

test('T07.09 archive stops the sessions, the migrated desktop conversation among them, and opens nothing outside the app', async ({ page }) => {
  const sid = await withRun()
  const dialog = await openArchiveDialog(page)
  // The slow session and t-waiting, a v1 desktop question that loaded as a waiting app session (T18.03).
  await expect(dialog.getByText('2 Claude sessions stop now; their conversations are kept.')).toBeVisible()
  await expect(dialog).not.toContainText(/desktop/i)
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(toasts(page)).toContainText('Archived Playground')

  await expect.poll(() => stateOf(sid)).toBe('stopped')
  // The desktop app was not opened.
  expect(openerCalls()).toEqual([])
})

test('T07.09 the stopped task waits on the archived board with no pulse or Respond, and counts nowhere', async ({ page }) => {
  const sid = await withRun()
  const dialog = await openArchiveDialog(page)
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(() => stateOf(sid)).toBe('stopped')
  await expect(page).toHaveURL(`${run.url}/`)

  await page.goto(`${run.url}/projects/p-playground`)
  const card = page.locator(`[data-task-id="${ID}"]`)
  await expect(page.getByRole('region', { name: /^Waiting for you/ }).locator(`[data-task-id="${ID}"]`)).toBeVisible()
  await expect(card).toContainText(STOPPED)
  await expect(card).not.toContainText('Respond')
  await expect(card.getByRole('button', { name: /Respond/ })).toHaveCount(0)
  await expect(card.locator('.cc-task__live--waiting, .cc-pulse, [data-pulse]')).toHaveCount(0)
  await expect(page.getByText(/2 background runs were stopped; their conversations are kept\./)).toBeVisible()
  expect(await taskOf()).toMatchObject({ status: 'waiting', session: { stopped: { by: 'archive' } } })

  // Home no longer carries the project, so the stopped task is not in any count there.
  await page.goto(`${run.url}/`)
  await expect(page.getByRole('main')).not.toContainText('Fix login copy')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ })).toHaveCount(0)
})

test('T07.09 unarchive keeps the task in Waiting with Respond to continue', async ({ page }) => {
  const sid = await withRun()
  const dialog = await openArchiveDialog(page)
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(() => stateOf(sid)).toBe('stopped')
  await toasts(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)

  const card = page.getByRole('region', { name: /^Waiting for you/ }).locator(`[data-task-id="${ID}"]`)
  await expect(card).toContainText(`${STOPPED}. Respond to continue.`)
  expect((await taskOf()).status).toBe('waiting')
  expect(await stateOf(sid)).toBe('stopped')
})

test('T07.09 delete stops the background session, and Undo starts nothing', async ({ page }) => {
  const sid = await withRun()
  const dialog = await openDeleteDialog(page)
  await expect(dialog.getByText(/2 Claude sessions stop\./)).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  await expect.poll(() => stateOf(sid)).toBe('stopped')

  await toasts(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)
  await expect(page.locator(`[data-task-id="${ID}"]`)).toContainText('Stopped when the project was deleted. Respond to continue.')
  expect(openerCalls()).toEqual([])
  expect((await taskOf()).session).toMatchObject({ stopped: { by: 'delete' } })
})

test.describe('Cancel and Escape stop nothing', () => {
  test('T07.09 Archive dialog', async ({ page }) => {
    const sid = await withRun()
    const dialog = await openArchiveDialog(page)
    await expect(dialog.getByText('2 Claude sessions stop now; their conversations are kept.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Archive project' }).click()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(await stateOf(sid)).toBe('working')
    expect((await projectOf()).closedAt).toBeUndefined()
  })

  test('T07.09 Delete dialog', async ({ page }) => {
    const sid = await withRun()
    const dialog = await openDeleteDialog(page)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Delete project' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(await stateOf(sid)).toBe('working')
    expect((await taskOf()).session!.stopped).toBeUndefined()
  })
})
