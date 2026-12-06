import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// More options (T07.05, T16.04) and Stop in the drawer (T07.05, T18.01) on the `default` store, with the fake SDK standing in for `claude`. A
// background start is an app session (T18.01): the tests of Stop and focus make one through `POST /api/sessions`, as Don't open does.
// Every test starts its own server, because starting writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const TITLE = 'Fix login copy'
const ID = 't-login-copy'

test.beforeEach(() => test.setTimeout(120_000))
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const drawerOf = (page: Page) => page.getByRole('dialog', { name: TITLE, exact: true })
const dialogOf = (page: Page) => page.getByRole('dialog', { name: `Start “${TITLE}” in Claude` })
const taskOf = async (id = ID) => (await run.state()).tasks.find((t: Task) => t.id === id)!
async function post(route: string, body: unknown) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

async function start(page: Page, env: Record<string, string> = {}, route = `/projects/p-playground?task=${ID}`) {
  run = await startFixtureServer('default', undefined, env)
  await page.goto(`${run.url}${route}`)
  await expect(drawerOf(page)).toBeVisible()
}

/** An app session of the task that Juan is not looking at, as Don't open starts one; answers its id. */
async function startSession(prompt: string, taskId = ID): Promise<string> {
  const made = await post('/api/sessions', { owner: { kind: 'task', taskId }, prompt, permissionMode: 'acceptEdits', view: 'chat' })
  expect(made.status).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}

const settled = (where: Locator) => expect(where).toBeVisible()

test('T07.05 More options prefills the prompt, offers no picker or Git, traps Tab, and Escape returns focus to it (AC 1; T16.04 AC 13)', async ({ page }) => {
  await start(page)
  const details = 'The button says Sign on, and the error says Log in.'
  const saved = await post('/api/commands', { type: 'task.patch', payload: { id: ID, set: { details } }, expect: { details: (await taskOf()).details } })
  expect(saved.status).toBe(200)
  await expect(drawerOf(page).getByRole('textbox', { name: 'Details' })).toHaveValue(details)
  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  const dialog = dialogOf(page)
  await settled(dialog)
  const prompt = dialog.getByRole('textbox', { name: 'Prompt' })
  await expect(prompt).toBeFocused()
  await expect(prompt).toHaveValue(`${TITLE}\n\n${details.trim()}`)
  await expect(dialog.getByRole('radiogroup', { name: 'Permissions' })).toBeVisible()
  await expect(dialog.getByRole('radiogroup', { name: 'Opens in' })).toBeVisible()
  await expect(dialog.getByRole('combobox')).toHaveCount(1)
  await expect(dialog.getByText(/branch|worktree|pull request/i)).toHaveCount(0)
  await expect(dialog.getByRole('listbox')).toHaveCount(0)
  await expect(dialog).toContainText('Fixture Playground Project')

  // Tab stays in the Dialog, not the drawer behind it, in both directions.
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(drawerOf(page)).toBeVisible()
  await expect(drawerOf(page).getByRole('button', { name: 'More options' })).toBeFocused()
})

test('T07.05 Stop on a slow session ends the turn and leaves the task Waiting with "Stopped by you" (AC 4; T18.01 AC 4)', async ({ page }) => {
  await start(page)
  const id = await startSession(`${TITLE} #scenario:slow`)
  await expect(drawerOf(page).getByRole('region', { name: 'Claude is working' })).toBeVisible()

  await drawerOf(page).getByRole('button', { name: 'Stop' }).click()
  await expect(drawerOf(page).getByText('Stopped by you', { exact: false }).first()).toBeVisible({ timeout: 30_000 })
  await expect(drawerOf(page).getByRole('button', { name: 'Stop' })).toHaveCount(0)
  const stopped = await taskOf()
  expect(stopped.status).toBe('waiting')
  expect(stopped.session).toMatchObject({ kind: 'app', appSessionId: id, stopped: { by: 'you' } })
  expect(stopped.history.at(-1)).toMatchObject({ status: 'waiting', text: 'Stopped by you' })
  await expect(drawerOf(page).getByText('Stopped by you', { exact: true })).toBeVisible()
  // The conversation is kept: Open conversation stays.
  await expect(drawerOf(page).getByRole('button', { name: 'Open conversation' })).toBeVisible()
})

const focused = (page: Page) => page.evaluate(() => ({ tag: document.activeElement?.tagName, inDrawer: !!document.activeElement?.closest('[role="dialog"]') }))

test('T07.05 focus stays in the drawer after Stop, with the keyboard (QA07.05-01)', async ({ page }) => {
  await start(page)
  const drawer = drawerOf(page)
  await startSession(`${TITLE} #scenario:slow`)
  const strip = drawer.getByRole('region', { name: 'Claude is working' })
  await strip.focus()
  await expect(strip).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(strip.getByRole('button', { name: 'Open conversation' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(strip.getByRole('button', { name: 'Stop' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(strip).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: TITLE })).toBeFocused()
  expect(await focused(page)).toEqual({ tag: 'H2', inDrawer: true })
})

test('T07.05 focus stays in the drawer when the turn is stopped elsewhere while the strip has it (QA07.05-02)', async ({ page }) => {
  await start(page)
  const id = await startSession(`${TITLE} #scenario:slow`)
  const strip = drawerOf(page).getByRole('region', { name: 'Claude is working' })
  await strip.focus()
  await expect(strip).toBeFocused()
  // Another tab presses Stop: the strip goes away under the focus.
  expect((await post(`/api/sessions/${id}/interrupt`, {})).status).toBe(200)
  await expect(strip).toHaveCount(0)
  await expect.poll(() => focused(page)).toEqual({ tag: 'H2', inDrawer: true })
})
