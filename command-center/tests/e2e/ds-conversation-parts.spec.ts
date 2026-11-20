/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds "Conversation parts" section (T16.07). No data needed; the API is blocked (R-Q-3).
const section = '#ds-conversation-parts'

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await expect(page.locator(section)).toBeVisible()
}

// landmark-unique is off here only: the gallery repeats one component in many states, so several regions share a name ("Details of Ran npm test; ..."). The component tests run axe on each state alone.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.07 the Conversation parts section in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, () => open(page))
    const results = await new AxeBuilder({ page }).include(section).disableRules(['landmark-unique']).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T16.07 an ActivityGroup header opens with Enter and a row output scrolls with the keyboard', async ({ page }) => {
  await open(page)
  const head = page.locator(section).getByRole('button', { name: /^Steps:[ ]*4 steps/ }).first()
  await expect(head).toHaveAttribute('aria-expanded', 'false')
  await head.focus()
  await page.keyboard.press('Enter')
  await expect(head).toHaveAttribute('aria-expanded', 'true')
  const group = page.locator(section).getByRole('button', { name: /^Steps:[ ]*50 steps/ })
  const output = page.locator(section).getByRole('region', { name: 'Details of Ran step 1; use arrow keys to scroll' })
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await output.focus()
  const before = await output.evaluate((el) => el.scrollTop)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect(await output.evaluate((el) => el.scrollTop)).toBeGreaterThan(before)
})

test('T16.07 a SessionRow is one link named in visible order and is at least 44 px tall', async ({ page }) => {
  await open(page)
  const link = page.getByRole('link', { name: /^Fix login copy +Playground +Run `npm test`[?] +Waiting for you +2 min +Chat$/ })
  await expect(link).toHaveCount(1)
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

test('T16.07 at 360 px nothing scrolls the page sideways and SessionRow puts the badge under the text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const link = page.getByRole('link', { name: /^Fix login copy Playground Run/ })
  const main = (await link.locator('.cc-srow__main').boundingBox())!
  const side = (await link.locator('.cc-srow__side').boundingBox())!
  expect(side.y).toBeGreaterThanOrEqual(main.y + main.height - 1)
  const long = page.locator('.cc-srow__title').filter({ hasText: 'Fix the login copy and keep every caller' }).first()
  expect((await long.boundingBox())!.width).toBeLessThanOrEqual(360)
})

test('T16.07 only the error note is an alert and the streaming message is aria-busy with no live region', async ({ page }) => {
  await open(page)
  await expect(page.locator(section).getByRole('alert')).toHaveCount(3)
  await expect(page.locator(`${section} .cc-note:not(.cc-note--error)[role]`)).toHaveCount(0)
  const busy = page.locator(`${section} .cc-msg--plain[aria-busy="true"]`)
  await expect(busy).toHaveCount(1)
  await expect(busy.locator('[aria-live], [role="status"]')).toHaveCount(0)
})
