/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.09 panel organisms. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['agendapanel', 'attentionpanel', 'claudeworkingpanel', 'chatpanel', 'clientnotes']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.09 panel sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      // The gallery shows each panel in several states, so one landmark name repeats; a real page has each once (T13.02 checks that).
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).disableRules(['landmark-unique']).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.09 in the ChatPanel example a, Shift+Enter, b, Enter sends one message "a\nb" and clears the composer', async ({ page }) => {
  await open(page)
  const panel = page.locator('#ds-chatpanel')
  const input = panel.getByRole('textbox', { name: 'Message' }).first()
  await input.click()
  await page.keyboard.type('a')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('b')
  await expect(input).toHaveValue('a\nb')
  await page.keyboard.press('Enter')
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(panel).toContainText(String.raw`sent: "a\nb"`)
})

test('T03.09 the ChatPanel log is role="log"', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ds-chatpanel').getByRole('log').first()).toBeVisible()
  expect(await page.locator('#ds-chatpanel [role="log"]').count()).toBe(6)
})

test('T03.09 a ChatPanel code block wider than the bubble takes Tab and scrolls with the arrow keys (CR T03.06-02)', async ({ page }) => {
  await open(page)
  const region = page.locator('#ds-chatpanel').getByRole('region', { name: "Claude's message with code; use arrow keys to scroll" })
  await region.scrollIntoViewIfNeeded()
  expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await region.focus()
  await expect(region).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  const results = await new AxeBuilder({ page }).include('#ds-chatpanel').withRules(['scrollable-region-focusable']).analyze()
  expect(results.violations).toEqual([])
})

test('T03.16 the AttentionPanel Loading example has no text right of the heading', async ({ page }) => {
  await open(page)
  const loading = page.locator('#ds-attentionpanel section[aria-busy="true"]')
  await expect(loading.locator('.cc-panel__aside')).toHaveText('')
  await expect(loading).not.toContainText('Nothing needs you')
})

test('T03.09 AttentionPanel Show all expands a 2,000-character question and back', async ({ page }) => {
  await open(page)
  const panel = page.locator('#ds-attentionpanel section', { hasText: 'Decide the cut-over date' })
  const question = panel.locator('.cc-attn__q')
  expect(await question.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await panel.getByRole('button', { name: 'Show all' }).click()
  expect(await question.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  await panel.getByRole('button', { name: 'Show less' }).click()
  await expect(panel.getByRole('button', { name: 'Show all' })).toHaveAttribute('aria-expanded', 'false')
})

test('T03.09 Edit on a client note shows on keyboard focus and is reachable by Tab', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-clientnotes').getByRole('region', { name: 'Acme' })
  const edit = card.getByRole('button', { name: 'Edit note: Asked about the invoice…' })
  await expect(edit).toHaveCSS('opacity', '0')
  await edit.focus()
  await expect(edit).toHaveCSS('opacity', '1')
  await expect(edit).toBeFocused()
})

test('T03.09 under reduced motion nothing in the panels animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  for (const s of sections) {
    const animated = await page.locator(`#ds-${s} *`).evaluateAll((els) => els.filter((el) => getComputedStyle(el).animationName !== 'none').length)
    expect(animated, `#ds-${s}`).toBe(0)
  }
})

test('T03.09 at 360 px the panels do not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('T03.09 a ClaudeWorkingPanel row is named "‹title›, ‹project› · running N min" in the browser', async ({ page }) => {
  await open(page)
  const panel = page.locator('#ds-claudeworkingpanel')
  await expect(panel.getByRole('link', { name: 'Fix the login redirect, Acme portal · running 6 min' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Plan the week, General task · replying' })).toBeVisible()
})
