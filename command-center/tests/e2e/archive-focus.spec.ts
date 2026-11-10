import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// BUG-069 and BUG-070 on the `default` fixture store: Dashboards (p-dashboards) is active, Old Site (p-oldsite) is archived.
// Every test starts its own server, because archiving and deleting write to the store.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop().catch(() => {})
})

const focusedTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName)
const delayCommands = (page: Page, ms: number) =>
  page.route('**/api/commands', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms))
    await route.continue()
  })

test('BUG-069 focus is on the page, not BODY, after Archive project is confirmed', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archive project' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(page.locator('#cc-main')).toBeFocused()
  expect(await focusedTag(page)).not.toBe('BODY')
})

test('BUG-069 focus is on the page, not BODY, after Unarchive project', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite`)
  await page.getByRole('button', { name: 'Unarchive project' }).click()
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeVisible()
  await expect(page.locator('#cc-main')).toBeFocused()
  expect(await focusedTag(page)).not.toBe('BODY')
})

test('BUG-069 focus is on the page, not BODY, after Delete project is confirmed', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Delete project' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete project' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(page.locator('#cc-main')).toBeFocused()
  expect(await focusedTag(page)).not.toBe('BODY')
})

for (const action of ['Archive', 'Delete'] as const) {
  test(`BUG-070 the ${action} dialog stays open and busy while the command is in flight; Escape, Cancel and the scrim do nothing`, async ({ page }) => {
    await page.goto(`${run.url}/projects/p-dashboards/context`)
    await delayCommands(page, 1500)
    const posts: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/commands')) posts.push(r.url())
    })
    await page.getByRole('button', { name: `${action} project` }).first().click()
    const dialog = page.getByRole(action === 'Delete' ? 'alertdialog' : 'dialog')
    await dialog.getByRole('button', { name: `${action} project` }).click()
    await expect(dialog.getByRole('button', { name: `${action} project` })).toHaveAttribute('aria-busy', 'true')
    await page.keyboard.press('Escape')
    await dialog.getByRole('button', { name: 'Cancel' }).click({ force: true })
    await dialog.getByRole('button', { name: 'Close' }).click({ force: true })
    await page.mouse.click(5, 5)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveAttribute('aria-disabled', 'true')
    await expect(dialog).toHaveCount(0)
    expect(posts).toHaveLength(1)
    await expect(page).toHaveURL(`${run.url}/`)
  })
}

test('T13.08 a command that never answers is given up after 30 s: the dialog frees, says so, and focus stays inside it (AC 4)', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/api/commands', () => new Promise(() => {}))
  await page.goto(`${run.url}/projects/p-dashboards`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  const close = dialog.getByRole('button', { name: 'Close' })
  await expect(close).toHaveAttribute('aria-disabled', 'true')
  await close.focus()
  // Before 30 s nothing changes.
  await page.waitForTimeout(10_000)
  await page.keyboard.press('Escape')
  await close.click({ force: true })
  await expect(dialog).toBeVisible()
  await expect(close).toHaveAttribute('aria-disabled', 'true')
  await expect(dialog.getByRole('alert')).toHaveCount(0)

  await expect(dialog.getByRole('alert')).toContainText("Can't save", { timeout: 30_000 })
  await expect(close).not.toHaveAttribute('aria-disabled', 'true')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await focusedTag(page)).not.toBe('BODY')
})
