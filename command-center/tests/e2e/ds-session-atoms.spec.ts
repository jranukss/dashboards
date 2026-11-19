/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds "Session atoms" section (T16.01). No data needed; the API is blocked (R-Q-3).
const section = '#ds-session-atoms'

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await expect(page.locator(section)).toBeVisible()
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.01 the Session atoms section in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, () => open(page))
    const results = await new AxeBuilder({ page }).include(section).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T16.01 at 360 px the page does not scroll sideways; code scrolls inside itself and the table fits', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const pre = page.getByRole('region', { name: 'Code: js; use arrow keys to scroll' })
  expect(await pre.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  const table = page.getByRole('region', { name: 'Table; use arrow keys to scroll' })
  // overflow-wrap: anywhere lets the cells shrink, so this table fits; it must never be wider than the screen.
  expect((await table.boundingBox())!.width).toBeLessThanOrEqual(360)
  const word = page.locator(`${section} .cc-prose p`, { hasText: 'xxxxxxxxxx' })
  expect((await word.boundingBox())!.width).toBeLessThanOrEqual(360)
})

test('T16.01 a Choice row is 44 px tall and shows a 2 px focus ring on the whole row', async ({ page }) => {
  await open(page)
  const row = page.locator(`${section} .cc-choice`, { hasText: 'Start a new branch' })
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.getByRole('radio', { name: /^Start a new branch/ }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(row).toHaveCSS('outline-style', 'solid')
  await expect(row).toHaveCSS('outline-width', '2px')
})

test('T16.01 Space toggles a checkbox Choice and arrows move within a radio group', async ({ page }) => {
  await open(page)
  const box = page.getByRole('checkbox', { name: /^Start a Claude session for this task/ })
  await box.focus()
  await page.keyboard.press('Space')
  await expect(box).toBeChecked()
  const first = page.getByRole('radio', { name: /^Keep the current branch/ })
  await first.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: /^Start a new branch/ })).toBeChecked()
})

test('T16.01 Copy code reads Copied, writes the code, and the names match the contract', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  const block = page.locator(`${section} .cc-code`).first()
  await expect(block.getByRole('region', { name: 'Code: ts; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
  await block.getByRole('button', { name: 'Copy code' }).click()
  await expect(block.getByRole('button', { name: 'Copied' })).toBeVisible()
  await expect(block.getByRole('status')).toHaveText('Copied to clipboard')
  const pasted = await page.evaluate(() => navigator.clipboard.readText())
  expect(pasted.split(/\r?\n/)).toEqual(['export function add(a: number, b: number) {', '  return a + b', '}'])
  await expect(block.getByRole('button', { name: 'Copy code' })).toBeVisible({ timeout: 4000 })
})

test('T16.01 under reduced motion the SessionBadge pulse does not animate (negative)', async ({ page }) => {
  await open(page)
  const pulsing = page.locator(`${section} .cc-live--pulse`).first()
  expect(await pulsing.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await pulsing.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
})

test('T16.01 the term-* swatches change between light and dark', async ({ page }) => {
  await open(page)
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--term-bg').trim())
  const light = await bg()
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  expect(await bg()).not.toBe(light)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--chat-width').trim())).toBe('800px')
})
