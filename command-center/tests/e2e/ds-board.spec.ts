/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.08 organisms. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['boardcolumn', 'board']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.08 BoardColumn and Board sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      // The gallery repeats lane names across specimens; a real page has each once (T13.02 checks that).
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).disableRules(['landmark-unique']).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.08 the Move menu on the first gallery card lists top, up, down, bottom then the other lanes, with top and up disabled', async ({ page }) => {
  await open(page)
  const board = page.locator('#ds-board .cc-board').first()
  await board.getByRole('button', { name: 'Move Write the migration plan' }).click()
  // Menus open in other sections stay in the page; the one just opened is the last portal.
  const menu = page.getByRole('menu').last()
  await expect(menu.getByRole('menuitem')).toHaveText(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In progress', 'Waiting for you', 'In review', 'Done'])
  await expect(menu.getByRole('menuitem', { name: 'Move to top' })).toBeDisabled()
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeDisabled()
  await menu.getByRole('menuitem', { name: 'Done' }).click()
  await expect(page.locator('#ds-board')).toContainText('onMove("Write the migration plan", done, 0)')
})

test('T03.08 the Move menu stays inside the window for a card in the last lane', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await open(page)
  const grip = page.locator('#ds-board .cc-board').first().getByRole('button', { name: 'Move Agree the scope' })
  await grip.scrollIntoViewIfNeeded()
  await grip.click()
  const box = await page.getByRole('menu').last().boundingBox()
  const size = page.viewportSize()!
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(size.width)
  expect(box!.y + box!.height).toBeLessThanOrEqual(size.height)
})

test('T03.08 the empty Pending lane shows the EmptyState and no Add task row; a lane with cards keeps its row', async ({ page }) => {
  await open(page)
  const empty = page.locator('#ds-boardcolumn').getByRole('region', { name: 'Pending, 0 tasks' })
  await expect(empty.getByRole('heading', { name: 'No tasks in Playground yet' })).toBeVisible()
  await expect(empty.getByRole('button', { name: 'Add task to Playground' })).toHaveCount(0)
  const full = page.locator('#ds-boardcolumn').getByRole('region', { name: 'Pending, 2 tasks' })
  await expect(full.getByRole('button', { name: 'Add task to Playground' })).toBeVisible()
})

test('T03.08 Show older is keyboard operable and flips aria-expanded', async ({ page }) => {
  await open(page)
  const older = page.locator('#ds-boardcolumn').getByRole('button', { name: /older/ })
  await older.focus()
  await expect(older).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')
  await expect(older).toHaveText('Hide older (6)')
  await expect(older).toHaveAttribute('aria-expanded', 'true')
})

test('T03.08 the drop target lane is outlined with the accent in light and dark', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    const lane = page.locator('#ds-boardcolumn .cc-lane--target')
    const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())
    expect(accent).not.toBe('')
    const shadow = await lane.evaluate((el) => getComputedStyle(el).boxShadow)
    const probe = await page.evaluate((c) => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v }, accent)
    expect(shadow, colorScheme).toContain(probe)
  }
})

test('T03.08 under reduced motion nothing in these sections animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  for (const s of sections) {
    const animated = await page.locator(`#ds-${s} *`).evaluateAll((els) => els.filter((el) => getComputedStyle(el).animationName !== 'none').length)
    expect(animated, `#ds-${s}`).toBe(0)
  }
})

test('T03.08 at 360 px five lanes scroll sideways inside the board and the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const board = page.locator('#ds-board .ds-gallery__board-narrow .cc-board')
  await board.scrollIntoViewIfNeeded()
  expect(await board.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})
