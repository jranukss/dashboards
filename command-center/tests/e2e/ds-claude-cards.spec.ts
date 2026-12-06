/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds "Claude cards" section (T16.08). No data needed; the API is blocked (R-Q-3).
const section = '#ds-claude-cards'

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await expect(page.locator(section)).toBeVisible()
}

// landmark-unique is off here only: the gallery repeats one card in many states, so several regions share a name ("Command; use arrow keys to scroll"). The page docks one pending card, and the component tests run axe on each card alone.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.08 the Claude cards section in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, () => open(page))
    const results = await new AxeBuilder({ page }).include(section).disableRules(['landmark-unique']).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T16.08 at 360 px nothing scrolls the page sideways, buttons stack and are 44 px tall, and the diff scrolls inside itself', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const card = page.getByRole('region', { name: 'Claude wants to run a command' }).first()
  const buttons = card.locator('.cc-prompt__actions > .cc-btn')
  const boxes = await buttons.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))
  expect(boxes.length).toBe(3)
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44)
  expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(1)
  const diff = page.getByRole('region', { name: 'Changes to src/checkout/totals.ts; use arrow keys to scroll' }).first()
  expect(await diff.evaluate((el) => el.scrollWidth > el.clientWidth && el.scrollHeight > el.clientHeight)).toBe(true)
  expect((await diff.boundingBox())!.width).toBeLessThanOrEqual(360)
})

test('T16.08 Tab order in a pending command card: heading, command, note link, Allow once, Always allow, Deny; Escape changes nothing (T16.22)', async ({ page }) => {
  await open(page)
  const card = page.getByRole('region', { name: 'Claude wants to run a command' }).first()
  await card.getByRole('heading').focus()
  await page.keyboard.press('Tab')
  await expect(card.getByRole('region', { name: 'Command; use arrow keys to scroll' })).toBeFocused()
  for (const name of ['Tell Claude what to do instead', 'Allow once', 'Always allow', 'Deny']) {
    await page.keyboard.press('Tab')
    await expect(card.getByRole('button', { name })).toBeFocused()
  }
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Tell Claude what to do instead' }).focus()
  await page.keyboard.press('Enter')
  await expect(card.getByRole('textbox', { name: /Tell Claude what to do instead/ })).toBeFocused()
})

test('T16.08 in the four-question card Send answers stays off with its reason; spaces in Other do not count', async ({ page }) => {
  await open(page)
  const card = page.getByRole('region', { name: 'Claude has 4 questions' }).first()
  const send = card.getByRole('button', { name: 'Send answers' })
  await expect(send).toBeDisabled()
  await expect(card.getByText('Answer every question to send.')).toBeVisible()
  await card.getByRole('group', { name: /Which folders may Claude change/ }).getByRole('checkbox', { name: 'Other' }).check()
  await card.getByRole('textbox', { name: /Which folders may Claude change/ }).fill('   ')
  await expect(send).toBeDisabled()
  await card.getByRole('textbox', { name: /Which folders may Claude change/ }).fill('scripts')
  await expect(send).toBeEnabled()
})
