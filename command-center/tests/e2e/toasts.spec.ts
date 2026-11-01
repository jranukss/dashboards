import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// The toast queue playground in the /__ds gallery fires every kind of toast into the real region.
test.beforeEach(async ({ page }) => {
  // Keep tests away from the prototype's API, which reads ~/.claude and writes data/ (R-Q-3).
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await page.locator('#ds-toast-queue').scrollIntoViewIfNeeded()
})

// The playground's toasts run no commands, but Undo is a saving action: it waits while the fixture server is cut off (T04.05).
const reachServer = async (page: import('@playwright/test').Page) => {
  await page.unroute('**/api/**')
  await page.goto('/__ds')
  await page.locator('#ds-toast-queue').scrollIntoViewIfNeeded()
}

const fire = (page: import('@playwright/test').Page, name: string) => page.locator('#ds-toast-queue').getByRole('button', { name, exact: true }).click()
const region = (page: import('@playwright/test').Page) => page.locator('.cc-toast-region')

test('T04.02 a toast without an action closes after 5 s, and not while hovered', async ({ page }) => {
  await fire(page, 'Copied path')
  const toast = region(page).getByRole('status')
  await expect(toast).toHaveText(/Copied path/)
  await toast.hover()
  await page.waitForTimeout(5600)
  await expect(toast).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(toast).toBeHidden({ timeout: 8000 })
})

test('T04.02 Ctrl+Z runs the Undo outside a text field and closes the toast; the Undo toast has no timer', async ({ page }) => {
  await reachServer(page)
  await fire(page, 'Deleted task, Undo')
  const toast = region(page).getByRole('status')
  await expect(toast).toContainText('Deleted “1:1 with Kevin”')
  await page.waitForTimeout(5600)
  await expect(toast).toBeVisible()
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  await page.keyboard.press('Control+z')
  await expect(toast).toBeHidden()
})

test('T04.02 Ctrl+Z in a text field leaves the Undo toast alone', async ({ page }) => {
  await fire(page, 'Deleted task, Undo')
  const input = page.getByRole('textbox').first()
  await input.focus()
  await page.keyboard.press('Control+z')
  await expect(region(page).getByRole('status')).toBeVisible()
})

test('T04.02 the question toast steps aside for a toast and waits behind an Undo', async ({ page }) => {
  await fire(page, 'One question')
  await expect(region(page).getByRole('alert')).toContainText('Claude needs an answer in Dashboards')
  await fire(page, 'Deleted task, Undo')
  await expect(region(page).getByRole('alert')).toHaveCount(0)
  await fire(page, 'Three questions')
  await expect(region(page).getByRole('status')).toContainText('Deleted')
  await region(page).getByRole('button', { name: 'Close' }).click()
  await expect(region(page).getByRole('alert')).toContainText('Claude needs answers in 3 tasks')
})

test('T04.02 an Undo the server refuses explains itself', async ({ page }) => {
  await reachServer(page)
  await fire(page, 'Deleted task, Undo refused')
  await region(page).getByRole('button', { name: 'Undo' }).click()
  await expect(region(page).getByRole('status')).toContainText("Couldn't undo: this was already deleted for good.")
})

test('T04.02 the region sits left of the drawer while it is open', async ({ page }) => {
  await fire(page, 'Drawer open')
  await expect(page.locator('.cc-toast-region--drawer')).toHaveCount(1)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T04.02 axe with a toast showing in ${colorScheme} has no violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await fire(page, 'Deleted task, Undo')
    await expect(region(page).getByRole('status')).toBeVisible()
    const results = await new AxeBuilder({ page }).include('.cc-toast-region').analyze()
    expect(results.violations).toEqual([])
    await fire(page, 'One question')
    await region(page).getByRole('button', { name: 'Close' }).click()
    await fire(page, 'Warning')
    await expect(region(page).getByRole('alert')).toBeVisible()
    expect((await new AxeBuilder({ page }).include('.cc-toast-region').analyze()).violations).toEqual([])
  })
}

test('T04.02 keyboard close returns focus', async ({ page }) => {
  const trigger = page.locator('#ds-toast-queue').getByRole('button', { name: 'Task added, View', exact: true })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(region(page).getByRole('status')).toBeVisible()
  // The region follows the playground buttons, so Tab goes through them and into the toast from the last one: that is where focus must come back to.
  const lastButton = page.locator('#ds-toast-queue').getByRole('button', { name: 'Drawer open', exact: true })
  const close = region(page).getByRole('button', { name: 'Close' })
  for (let i = 0; i < 80 && !(await close.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Space')
  await expect(region(page).getByRole('status')).toBeHidden()
  await expect(lastButton).toBeFocused()
})

test('T04.05 while the server is unreachable Undo is disabled with the reason and Ctrl+Z does nothing; Close works', async ({ page }) => {
  await fire(page, 'Deleted task, Undo')
  const toast = region(page).getByRole('status')
  const undo = region(page).getByRole('button', { name: 'Undo' })
  await expect(undo).toBeDisabled()
  await expect(undo).toHaveAttribute('title', "Can't save: Command Center's server isn't reachable.")
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(5600)
  await expect(toast).toBeVisible()
  await region(page).getByRole('button', { name: 'Close' }).click()
  await expect(toast).toBeHidden()
})

test('T04.05 View stays enabled while the server is unreachable', async ({ page }) => {
  await fire(page, 'Task added, View')
  await expect(region(page).getByRole('button', { name: 'View' })).toBeEnabled()
})

test('T04.05 the server coming back enables Undo without a reload', async ({ page }) => {
  await fire(page, 'Deleted task, Undo')
  await expect(region(page).getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.unroute('**/api/**')
  await expect(region(page).getByRole('button', { name: 'Undo' })).toBeEnabled({ timeout: 20_000 })
})
