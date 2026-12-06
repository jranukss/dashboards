import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ClaudeSession, Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// Archiving a project or deleting a task stops the Claude sessions it owns (T15.08) on the `default` store, with the fake SDK
// standing in for Claude (CC_FAKE_SDK=1). Every test starts its own server, because starting a session writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const sessionOf = async (id: string) => (await run.state()).sessions.find((s: ClaudeSession) => s.id === id)!

async function post(route: string, body: object = {}) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

/** Makes a session and sends `prompt` as its first message when given; answers its id. */
async function start(owner: object, prompt?: string): Promise<string> {
  const res = await post('/api/sessions', { owner, ...(prompt && { prompt }) })
  expect(res.status, await res.clone().text()).toBe(201)
  return ((await res.json()) as { sessionId: string }).sessionId
}

test('T15.08 archive with sessions, unarchive, resume (AC 1, AC 2, AC 7)', async ({ page }) => {
  const working = await start({ kind: 'task', taskId: 't-login-copy' }, 'Fix the copy #scenario:slow')
  const waiting = await start({ kind: 'project', projectId: 'p-playground' }, 'Run the tests #scenario:permission')
  const idle = await start({ kind: 'project', projectId: 'p-playground' })
  await expect.poll(async () => [(await sessionOf(working)).state, (await sessionOf(waiting)).state, (await sessionOf(idle)).state]).toEqual(['working', 'waiting', 'idle'])

  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  const dialog = page.getByRole('dialog', { name: 'Archive Playground?' })
  // The working and the waiting session, and t-waiting: a v1 desktop question that loads as a waiting app session (T18.03).
  await expect(dialog.getByText('3 Claude sessions stop now; their conversations are kept.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Archive project' }).click()

  await expect.poll(async () => [(await sessionOf(working)).state, (await sessionOf(waiting)).state], { timeout: 5000 }).toEqual(['stopped', 'stopped'])
  expect((await sessionOf(idle)).state).toBe('idle')
  expect(await taskOf('t-login-copy')).toMatchObject({ status: 'waiting', session: { appSessionId: working, stopped: { by: 'archive' } } })

  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('button', { name: 'Unarchive project' }).click()
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeVisible()
  const card = lane(page, /^Waiting for you/).getByText('Fix login copy')
  await expect(card).toBeVisible()
  await expect(lane(page, /^Waiting for you/).getByText('Stopped when the project was archived. Respond to continue.').first()).toBeVisible()

  expect((await post(`/api/sessions/${working}/send`, { text: 'go on #scenario:reply' })).status).toBe(200)
  await expect(lane(page, /^In review/).getByText('Fix login copy')).toBeVisible()
  expect((await sessionOf(working)).claudeSessionId).toBeTruthy()
  expect((await taskOf('t-login-copy')).session).toMatchObject({ appSessionId: working })
  expect((await taskOf('t-login-copy')).session).not.toHaveProperty('stopped')
})

test('T20.11 an archived project\'s working sessions show C-CHAT-11 only, never Stopped by you (AC 2, BUG-102)', async ({ page }) => {
  const project = await start({ kind: 'project', projectId: 'p-playground' }, 'Go #scenario:slow')
  const task = await start({ kind: 'task', taskId: 't-login-copy' }, 'Fix the copy #scenario:slow')
  await expect.poll(async () => [(await sessionOf(project)).state, (await sessionOf(task)).state]).toEqual(['working', 'working'])

  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  await page.getByRole('dialog', { name: 'Archive Playground?' }).getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(async () => [(await sessionOf(project)).state, (await sessionOf(task)).state], { timeout: 5000 }).toEqual(['stopped', 'stopped'])

  for (const id of [project, task]) {
    await page.goto(`${run.url}/sessions/${id}`)
    const log = page.getByRole('log', { name: 'Session messages' })
    await expect(log.getByText('Stopped when the project was archived. Send a message to continue.')).toBeVisible()
    await expect(log.getByText('Stopped by you.')).toHaveCount(0)
  }
})

test('T15.08 archiving a project whose only running session is the migrated desktop question says 1, and an idle session adds nothing (AC 4)', async ({ page }) => {
  await start({ kind: 'project', projectId: 'p-playground' })
  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  const dialog = page.getByRole('dialog', { name: 'Archive Playground?' })
  await expect(dialog.getByText(/open tasks? stays?|stay as they are/)).toBeVisible()
  await expect(dialog.getByText(/Claude sessions? stops?/)).toHaveText('1 Claude session stops now; its conversation is kept.')
})

test('T15.08 delete task with Undo (AC 5)', async ({ page }) => {
  const id = await start({ kind: 'task', taskId: 't-login-copy' }, 'Fix the copy #scenario:slow')
  await expect.poll(async () => (await sessionOf(id)).state).toBe('working')
  await page.goto(`${run.url}/projects/p-playground`)
  await lane(page, /^In progress/).locator('.cc-task', { hasText: 'Fix login copy' }).click()
  await page.getByRole('dialog', { name: 'Fix login copy' }).getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()

  const waiting = lane(page, /^Waiting for you/).getByText('Fix login copy')
  await expect(waiting).toBeVisible()
  expect(await taskOf('t-login-copy')).toMatchObject({ status: 'waiting', session: { appSessionId: id, stopped: { by: 'you' } } })
  expect((await sessionOf(id)).state).toBe('stopped')

  expect((await post(`/api/sessions/${id}/send`, { text: 'go on #scenario:reply' })).status).toBe(200)
  await expect(lane(page, /^In review/).getByText('Fix login copy')).toBeVisible()
  expect((await taskOf('t-login-copy')).session).not.toHaveProperty('stopped')
})
