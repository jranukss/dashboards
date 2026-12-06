import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// The task drawer (T06.04) on the `default` fixture store, and `big` for the long Project list. Every test starts its own server, because edits write to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let commands: string[] = []

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000)
  commands = []
  page.on('request', (r) => {
    if (r.url().includes('/api/commands')) commands.push(r.url())
  })
})

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

async function start(page: Page, store: string, path: string) {
  run = await startFixtureServer(store)
  await page.goto(`${run.url}${path}`)
}

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const card = (where: Locator, title: string) => where.locator('.cc-task', { hasText: title })
const drawerOf = (page: Page, name: string) => page.getByRole('dialog', { name })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!

test('T06.04 due date updates card and Due dates (AC 1)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  const pending = lane(page, /^Pending/)
  await card(pending, 'Fix login copy').getByRole('button', { name: /^Fix login copy/ }).click()
  const drawer = drawerOf(page, 'Fix login copy')
  await expect(drawer).toBeVisible()
  await drawer.getByLabel('Due', { exact: true }).fill('2026-12-24')
  // The card behind the scrim shows the date without a reload, and the store has it.
  await expect(card(pending, 'Fix login copy')).toContainText('Dec 24')
  await expect.poll(async () => (await taskOf('t-login-copy')).due).toBe('2026-12-24')
  await drawer.getByRole('button', { name: 'Clear due date' }).click()
  await expect(card(pending, 'Fix login copy')).not.toContainText('Dec 24')
  await expect.poll(async () => (await taskOf('t-login-copy')).due).toBeUndefined()
})

test('T06.04 Edit title: Enter saves and puts focus on the pen; an empty title reverts (AC 2)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-onboarding')
  const drawer = drawerOf(page, 'Write onboarding checklist')
  await expect(drawer.getByRole('heading', { name: 'Write onboarding checklist' })).toBeFocused()
  await drawer.getByRole('button', { name: 'Edit title' }).click()
  const input = drawer.getByRole('textbox', { name: 'Title' })
  await expect(input).toBeFocused()
  await input.fill('Write the onboarding checklist')
  await input.press('Enter')
  const renamed = drawerOf(page, 'Write the onboarding checklist')
  await expect(renamed.getByRole('heading', { name: 'Write the onboarding checklist' })).toBeVisible()
  await expect(renamed.getByRole('button', { name: 'Edit title' })).toBeFocused()
  await expect(card(lane(page, /^Pending/), 'Write the onboarding checklist')).toBeVisible()
  await expect.poll(async () => (await taskOf('t-onboarding')).title).toBe('Write the onboarding checklist')

  // Negative: an empty title is not saved, and the old one is back.
  const before = commands.length
  await renamed.getByRole('button', { name: 'Edit title' }).click()
  await renamed.getByRole('textbox', { name: 'Title' }).fill('')
  await page.keyboard.press('Tab')
  await expect(renamed.getByRole('heading', { name: 'Write the onboarding checklist' })).toBeVisible()
  await expect(renamed.getByRole('textbox', { name: 'Title' })).toHaveCount(0)
  expect(commands.length).toBe(before)
})

test('T06.04 Escape in the title field reverts it and keeps the drawer open', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-onboarding')
  const drawer = drawerOf(page, 'Write onboarding checklist')
  await drawer.getByRole('button', { name: 'Edit title' }).click()
  await drawer.getByRole('textbox', { name: 'Title' }).fill('Something else')
  await page.keyboard.press('Escape')
  await expect(drawer.getByRole('heading', { name: 'Write onboarding checklist' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Edit title' })).toBeFocused()
  expect(commands).toEqual([])
})

test('T06.04 a general task offers three statuses in Move to (AC 3)', async ({ page }) => {
  await start(page, 'default', '/general?task=t-kevin')
  const drawer = drawerOf(page, 'Give Kevin feedback about undocumented Jira tickets')
  await expect(drawer.getByRole('link', { name: 'General task' })).toBeVisible()
  await expect(drawer.getByLabel('Move to').getByRole('option')).toHaveText(['Pending', 'In progress', 'Done'])
})

test('T06.04 Move to puts a project task at the top of its new column and the badge follows', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  await card(lane(page, /^Pending/), 'Fix login copy').getByRole('button', { name: /^Fix login copy/ }).click()
  const drawer = drawerOf(page, 'Fix login copy')
  await expect(drawer.getByLabel('Move to').getByRole('option')).toHaveCount(5)
  await drawer.getByLabel('Move to').selectOption('review')
  await expect(drawer.locator('.cc-drawer__eyebrow .cc-badge')).toHaveText('In review')
  await expect(lane(page, /^In review/).locator('.cc-task').first()).toContainText('Fix login copy')
})

test('T06.04 a general task with a conversation moved into Dashboards keeps it (AC 4)', async ({ page }) => {
  await start(page, 'default', '/general?task=t-steven')
  const drawer = drawerOf(page, 'Help Steven understand the Agent SDK')
  await drawer.getByLabel('Project').selectOption('p-dashboards')
  await expect(page.getByText('Moved to Dashboards. The conversation stays with the task.')).toBeVisible()
  await expect.poll(async () => (await taskOf('t-steven')).projectId).toBe('p-dashboards')
  expect((await taskOf('t-steven')).chat).toBeDefined()
  await page.goto(`${run.url}/projects/p-dashboards`)
  await expect(page.getByRole('button', { name: /^Help Steven understand the Agent SDK/ })).toBeVisible()
})

test('T06.04 a task with a Claude session cannot change project', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-working')
  const drawer = drawerOf(page, 'Wire calendar refresh')
  await expect(drawer.getByLabel('Project')).toBeDisabled()
  await expect(drawer.getByText(/^Linked to a Claude session in /)).toBeVisible()
})

test('T06.04 Escape returns focus to the card that opened the drawer (AC 5)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  const open = card(lane(page, /^Pending/), 'Fix login copy').getByRole('button', { name: /^Fix login copy/ })
  await open.click()
  await expect(drawerOf(page, 'Fix login copy')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawerOf(page, 'Fix login copy')).toBeHidden()
  await expect(open).toBeFocused()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
})

test('T06.04 an archived project\'s task is read-only with no pen (AC 6)', async ({ page }) => {
  await start(page, 'default', '/projects/p-oldsite?task=t-old-pending')
  const drawer = drawerOf(page, 'Redirect the old contact page')
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Edit title' })).toHaveCount(0)
  for (const control of [drawer.getByLabel('Details'), drawer.getByLabel('Move to'), drawer.getByLabel('Project'), drawer.getByLabel('Due', { exact: true }), drawer.getByRole('radio').first()]) await expect(control).toBeDisabled()
  await expect(drawer.getByText('Read-only while the project is archived')).toBeVisible()
  expect(commands).toEqual([])
})

test('T06.04 the browser Back button closes the drawer (AC 7)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  await card(lane(page, /^Pending/), 'Fix login copy').getByRole('button', { name: /^Fix login copy/ }).click()
  await expect(drawerOf(page, 'Fix login copy')).toBeVisible()
  await page.goBack()
  await expect(drawerOf(page, 'Fix login copy')).toBeHidden()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await page.goForward()
  await expect(drawerOf(page, 'Fix login copy')).toBeVisible()
})

test('T06.04 details are saved on blur, Escape reverts, and a draft survives a reload', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  const drawer = drawerOf(page, 'Fix login copy')
  const details = drawer.getByLabel('Details')
  await details.fill('First thoughts')
  await page.keyboard.press('Escape')
  await expect(details).toHaveValue('')
  await expect(drawer).toBeVisible()
  await details.fill('Check the empty state copy')
  await page.reload()
  await expect(drawerOf(page, 'Fix login copy').getByLabel('Details')).toHaveValue('Check the empty state copy')
  expect((await taskOf('t-login-copy')).details).toBe('')
  const again = drawerOf(page, 'Fix login copy').getByLabel('Details')
  await again.focus()
  await again.blur()
  await expect.poll(async () => (await taskOf('t-login-copy')).details).toBe('Check the empty state copy')
})

test('T06.04 a task deleted elsewhere closes its drawer with a toast', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  await expect(drawerOf(page, 'Fix login copy')).toBeVisible()
  const task = await taskOf('t-login-copy')
  await fetch(`${run.url}/api/commands`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: run.url },
    body: JSON.stringify({ type: 'task.delete', payload: { id: 't-login-copy' }, expect: { rev: task.rev } }),
  })
  await expect(drawerOf(page, 'Fix login copy')).toBeHidden()
  await expect(page.getByText('This task was deleted in another tab.')).toBeVisible()
})

test('T06.04 lists inside the drawer are reachable (AC 8)', async ({ page }) => {
  await start(page, 'big', '/projects/p-big-01?task=t-big-001')
  const drawer = page.getByRole('dialog').and(page.locator('[aria-modal="true"]'))
  await expect(drawer.getByRole('heading', { level: 2 })).toBeFocused()
  // Move to is a native select: its options are in the dialog.
  await expect(drawer.getByLabel('Move to').getByRole('option')).toHaveCount(5)
  // The Project Combobox: 51 options, a listbox owned by the combobox, inside the dialog.
  const project = drawer.getByRole('combobox', { name: 'Project' })
  await project.focus()
  await page.keyboard.press('ArrowDown')
  const list = drawer.getByRole('listbox')
  await expect(list).toBeVisible()
  expect(await list.getByRole('option').count()).toBeGreaterThan(12)
  const active = await project.getAttribute('aria-activedescendant')
  await page.keyboard.press('ArrowDown')
  expect(await project.getAttribute('aria-activedescendant')).not.toBe(active)
  // Escape closes the list only.
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(drawer).toBeVisible()
  // Tab never leaves the drawer.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-modal="true"]'))).toBe(true)
  }
  // Choosing with Enter moves the task.
  await project.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('Big Project 07')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await taskOf('t-big-001')).projectId).toBe('p-big-07')
})

const DND_CLICK_GUARD_MS = 100

test('T06.04 @drag opening the drawer does not break dragging or the Move menu', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  const pending = lane(page, /^Pending/)
  await card(pending, 'Fix login copy').getByRole('button', { name: /^Fix login copy/ }).click()
  await expect(drawerOf(page, 'Fix login copy')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawerOf(page, 'Fix login copy')).toBeHidden()
  // Mouse drag, as drag.spec.ts does it, after the drawer has been opened and closed.
  const from = (await card(pending, 'Fix login copy').boundingBox())!
  const to = (await card(pending, 'Write onboarding checklist').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 6, { steps: 30 })
  await page.mouse.up()
  await expect.poll(async () => (await pending.locator('.cc-task__titletext').allTextContents())[0]).toBe('Fix login copy')
  // Let the drop settle before the next click: focus is still on the card and the server has the order.
  await expect(card(pending, 'Fix login copy').getByRole('button', { name: /^Fix login copy/ })).toBeFocused()
  await expect.poll(async () => (await taskOf('t-login-copy')).order < (await taskOf('t-onboarding')).order).toBe(true)
  // dnd-kit keeps swallowing clicks for 50 ms after a drag ends (AbstractPointerSensor.detach, no state to wait on), so a click that fast, which a person cannot make, does nothing (BUG-067).
  await page.waitForTimeout(DND_CLICK_GUARD_MS)
  await page.getByRole('button', { name: 'Move Fix login copy' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  // A card still opens the drawer after a drag.
  await card(pending, 'Write onboarding checklist').getByRole('button', { name: /^Write onboarding checklist/ }).click()
  await expect(drawerOf(page, 'Write onboarding checklist')).toBeVisible()
})

// History and Delete task (T06.05) on the default store: "Fix login copy" is a Pending task of Playground created three days ago.
const pendingTitles = (page: Page) => lane(page, /^Pending/).locator('.cc-task').evaluateAll((els) => els.map((el) => el.querySelector('h3, .cc-task__title')?.textContent?.trim()))

test('T06.05 History shows the newest entry first, time for today and the date for an earlier day (AC 3)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  const drawer = drawerOf(page, 'Fix login copy')
  await drawer.getByLabel('Move to').selectOption('review')
  const items = drawer.getByRole('region', { name: 'History' })
  await expect(items.getByRole('listitem')).toHaveCount(2)
  await expect(items.getByRole('listitem').first()).toContainText('Moved to In review')
  await expect(items.getByRole('listitem').first().locator('time')).toHaveText(/^\d\d:\d\d$/)
  await expect(items.getByRole('listitem').last()).toContainText('Created')
  await expect(items.getByRole('listitem').last().locator('time')).toHaveText(/^[A-Z][a-z]{2} \d+ · \d\d:\d\d$/)
})

test('T06.05 delete and Undo keep position (AC 1)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground')
  // The board renders after the data arrives: read the lane once the card is there, not at the load event (BUG-092).
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  const before = await pendingTitles(page)
  expect(before).toContain('Fix login copy')
  await card(lane(page, /^Pending/), 'Fix login copy').click()
  await drawerOf(page, 'Fix login copy').getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
  await expect(card(page.locator('main'), 'Fix login copy')).toHaveCount(0)
  expect((await run.state()).tasks.some((t: Task) => t.id === 't-login-copy')).toBe(false)
  // The opener card is gone: focus falls back to the main region, never the body (BUG-033).
  await expect(page.locator('main#cc-main')).toBeFocused()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await pendingTitles(page)).toEqual(before)
  await expect.poll(async () => (await run.state()).pendingDeletes).toEqual([])
})

test('T06.05 a closed Undo toast makes the delete final (AC 2)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  await drawerOf(page, 'Fix login copy').getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeHidden()
  await expect.poll(async () => (await run.state()).pendingDeletes).toEqual([])
  await page.keyboard.press('Control+z')
  expect((await run.state()).tasks.some((t: Task) => t.id === 't-login-copy')).toBe(false)
  await expect(card(page.locator('main'), 'Fix login copy')).toHaveCount(0)
})

test('T06.05 Ctrl+Z restores the task even after another task\'s drawer opened', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  await drawerOf(page, 'Fix login copy').getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
  await card(page.locator('main'), 'Write onboarding checklist').click()
  await expect(drawerOf(page, 'Write onboarding checklist')).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await run.state()).tasks.some((t: Task) => t.id === 't-login-copy')).toBe(true)
})

test('T06.05 Delete task is disabled while the server is unreachable, fires nothing, and works again when it is back (AC 4)', async ({ page }) => {
  await start(page, 'default', '/projects/p-playground?task=t-login-copy')
  const remove = drawerOf(page, 'Fix login copy').getByRole('button', { name: 'Delete task' })
  await expect(remove).toBeEnabled()
  const port = Number(new URL(run.url).port)
  await run.stop()
  await expect(remove).toBeDisabled({ timeout: 20_000 })
  await expect(remove).toHaveAttribute('title', "Can't save: Command Center's server isn't reachable.")
  await remove.click({ force: true })
  expect(commands).toEqual([])
  run = await startFixtureServer('default', port)
  await expect(remove).toBeEnabled({ timeout: 30_000 })
  await remove.click()
  await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
})

// A field that saves on blur, edited and then Delete task pressed at once (CR06.05-01): the delete must still happen, with no "newer data" notice.
for (const [name, edit] of [
  ['Due', async (drawer: Locator) => drawer.getByLabel('Due', { exact: true }).fill('2026-12-01')],
  ['Details', async (drawer: Locator) => drawer.getByRole('textbox', { name: 'Details' }).fill('Something new')],
] as const) {
  test(`T06.05 ${name} edited and Delete task pressed at once still deletes the task (CR06.05-01)`, async ({ page }) => {
    await start(page, 'default', '/projects/p-playground?task=t-login-copy')
    const drawer = drawerOf(page, 'Fix login copy')
    await edit(drawer)
    await drawer.getByRole('button', { name: 'Delete task' }).click()
    await expect(page.getByText('Deleted “Fix login copy”')).toBeVisible()
    await expect(page.getByText('Loaded newer data saved in another tab')).toHaveCount(0)
    await expect.poll(async () => (await run.state()).pendingDeletes.length).toBe(1)
    expect((await run.state()).tasks.some((t: Task) => t.id === 't-login-copy')).toBe(false)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  })
}
