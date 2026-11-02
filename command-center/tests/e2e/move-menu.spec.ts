import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The grip's Move menu (T06.03, Q-049) on the `default` fixture store. Playground's Pending lane holds: Write onboarding
// checklist, Fix login copy, a 180-character title, Renew the staging certificate. Every test starts its own server,
// because a pick writes to the store.
const RECONCILE = "Reconcile the quarterly onboarding checklist with the support handbook, the staging runbook and the vendor access list before the next release review..............................."
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let commands: string[] = []

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  commands = []
  page.on('request', (r) => {
    if (r.url().includes('/api/commands')) commands.push(r.url())
  })
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
})

test.afterEach(async () => {
  await run.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const titles = (where: Locator) => where.locator('.cc-task__titletext').allTextContents()
const card = (where: Locator, title: string) => where.locator('.cc-task', { hasText: title })
const gripOf = (where: Locator) => where.locator('.cc-task__grip')
const grip = (page: Page, title: string) => page.getByRole('button', { name: `Move ${title}` })
const menu = (page: Page) => page.getByRole('menu')
const pendingOrder = ['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate']

test('T06.03 @drag Move to top, with focus back on the grip', async ({ page }) => {
  const pending = lane(page, /^Pending/)
  const third = pending.locator('.cc-task').nth(2)
  await gripOf(third).click()
  await expect(menu(page).getByRole('menuitem')).toHaveText(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In progress', 'Waiting for you', 'In review', 'Done'])
  await menu(page).getByRole('menuitem', { name: 'Move to top' }).click()

  await expect.poll(() => titles(pending)).toEqual([RECONCILE, 'Write onboarding checklist', 'Fix login copy', 'Renew the staging certificate'])
  await expect(menu(page)).toHaveCount(0)
  await expect(gripOf(pending.locator('.cc-task').first())).toBeFocused()
  // A reorder is not announced with a toast; the live region says where the card went.
  await expect(page.getByRole('status').filter({ hasText: /^Moved Reconcile.* to position 1 of 4 in Pending\.$/ })).toHaveCount(1)
  await expect(page.locator('.cc-toast-region')).toHaveText('')
  const stored = (await run.state()).tasks.filter((t) => t.projectId === 'p-playground' && t.status === 'pending').sort((a, b) => a.order - b.order).map((t) => t.title)
  expect(stored).toEqual([RECONCILE, 'Write onboarding checklist', 'Fix login copy', 'Renew the staging certificate'])
  expect(commands.length).toBe(1)
})

test('T06.03 @drag Enter on the grip, Move to In review, with the toast', async ({ page }) => {
  const pending = lane(page, /^Pending/)
  const review = lane(page, /^In review/)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Enter')
  await expect(menu(page).getByRole('menuitem', { name: 'Move to top' })).toBeFocused()
  // Move to top, up, down, bottom, In progress, Waiting for you, In review.
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown')
  await expect(menu(page).getByRole('menuitem', { name: 'In review' })).toBeFocused()
  await page.keyboard.press('Enter')

  await expect.poll(async () => (await titles(review))[0]).toBe('Fix login copy')
  expect(await titles(pending)).toEqual(['Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
  await expect(page.locator('.cc-toast-region')).toContainText('Moved “Fix login copy” to In review')
  await expect(grip(page, 'Fix login copy')).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Moved Fix login copy to position 1 of 4 in In review.' })).toHaveCount(1)
  const task = (await run.state()).tasks.find((t) => t.title === 'Fix login copy')!
  expect(task.status).toBe('review')
  await page.reload()
  expect((await titles(lane(page, /^In review/)))[0]).toBe('Fix login copy')
})

test('T06.03 @drag disabled items at the ends', async ({ page }) => {
  const pending = lane(page, /^Pending/)
  await gripOf(pending.locator('.cc-task').first()).click()
  await expect(menu(page).getByRole('menuitem', { name: 'Move to top' })).toBeDisabled()
  await expect(menu(page).getByRole('menuitem', { name: 'Move up' })).toBeDisabled()
  await expect(menu(page).getByRole('menuitem', { name: 'Move down' })).toBeEnabled()
  // Picking a disabled item moves nothing and sends nothing.
  await menu(page).getByRole('menuitem', { name: 'Move up' }).click({ force: true })
  expect(await titles(pending)).toEqual(pendingOrder)
  expect(commands).toEqual([])
  await page.keyboard.press('Escape')

  await gripOf(pending.locator('.cc-task').last()).click()
  await expect(menu(page).getByRole('menuitem', { name: 'Move down' })).toBeDisabled()
  await expect(menu(page).getByRole('menuitem', { name: 'Move to bottom' })).toBeDisabled()
  await expect(menu(page).getByRole('menuitem', { name: 'Move up' })).toBeEnabled()
  expect(commands).toEqual([])
})

test('T06.03 @drag Space starts a drag, not the menu', async ({ page }) => {
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
  await expect(menu(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  expect(await titles(lane(page, /^Pending/))).toEqual(pendingOrder)
  expect(commands).toEqual([])
})

test('T06.03 @drag Escape, Tab and a click outside close the menu without moving anything', async ({ page }) => {
  const pending = lane(page, /^Pending/)
  const login = grip(page, 'Fix login copy')
  const closeWith = async (close: () => Promise<unknown>) => {
    await login.click()
    await expect(menu(page)).toBeVisible()
    await close()
    await expect(menu(page)).toHaveCount(0)
    await expect(login).toBeFocused()
    expect(await titles(pending)).toEqual(pendingOrder)
  }
  await closeWith(() => page.keyboard.press('Escape'))
  await closeWith(() => page.keyboard.press('Tab'))
  await closeWith(() => page.getByText('Drag cards to reorder or move them').click())
  expect(commands).toEqual([])
})
