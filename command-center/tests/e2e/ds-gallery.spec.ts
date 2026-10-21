/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.02 atoms. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['icon', 'button', 'iconbutton', 'statusbadge', 'tag', 'colordot', 'livedot', 'kbd']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.02 atom sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    for (const s of sections) {
      const section = page.locator(`#ds-${s}`)
      await expect(section).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.02 LiveDot is steady with a ring; pulse runs 3 × 1.6 s', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const steady = page.locator('#ds-livedot .cc-live:not(.cc-live--pulse)').first()
  await expect(steady).toHaveCSS('animation-name', 'none')
  expect(await steady.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/3px/)
  const pulse = page.locator('#ds-livedot .cc-live--pulse').first()
  await expect(pulse).toHaveCSS('animation-name', 'cc-pulse')
  await expect(pulse).toHaveCSS('animation-duration', '1.6s')
  await expect(pulse).toHaveCSS('animation-iteration-count', '3')
})

test('T03.02 under reduced motion no LiveDot animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const dots = page.locator('#ds-livedot .cc-live')
  await expect(dots.first()).toBeVisible()
  expect(await dots.count()).toBeGreaterThan(2)
  for (const dot of await dots.all()) await expect(dot).toHaveCSS('animation-name', 'none')
})

test('T03.02 Replay pulse remounts the dots so the pulse runs again', async ({ page }) => {
  await open(page)
  const marked = () => page.locator('[data-testid="ds-livedot-pulse"] .cc-live').first().evaluate((el) => (el as HTMLElement & { seen?: boolean }).seen === true)
  await page.locator('[data-testid="ds-livedot-pulse"] .cc-live').first().evaluate((el) => ((el as HTMLElement & { seen?: boolean }).seen = true))
  expect(await marked()).toBe(true)
  await page.getByRole('button', { name: 'Replay pulse' }).click()
  expect(await marked()).toBe(false)
})

test('T03.02 a loading Button is busy and a click does nothing', async ({ page }) => {
  await open(page)
  const busy = page.locator('#ds-button').getByRole('button', { name: 'Start in Claude' }).and(page.locator('[aria-busy="true"]'))
  // aria-disabled makes Playwright wait for the button to be enabled; force sends the real clicks anyway.
  await busy.click({ force: true })
  await busy.click({ force: true })
  await expect(page.locator('#ds-button')).toContainText('clicks counted: 0')
})

test('T03.02 Buttons and IconButtons show a 2 px focus ring and md is 44 px tall', async ({ page }) => {
  await open(page)
  const close = page.locator('#ds-iconbutton').getByRole('button', { name: 'Close' })
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await expect(close).toHaveCSS('outline-style', 'solid')
  await expect(close).toHaveCSS('outline-width', '2px')
  expect((await close.boundingBox())!.height).toBe(44)
  const md = page.locator('#ds-button').getByRole('button', { name: 'Button md' }).first()
  await md.focus()
  expect((await md.boundingBox())!.height).toBe(44)
})

test('T03.02 --chip-size replaces --control-xs at 22 px (negative)', async ({ page }) => {
  await open(page)
  const tokens = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement)
    return { chip: css.getPropertyValue('--chip-size').trim(), old: css.getPropertyValue('--control-xs').trim() }
  })
  expect(tokens).toEqual({ chip: '22px', old: '' })
  for (const sel of ['#ds-statusbadge .cc-badge', '#ds-tag .cc-tag', '#ds-kbd .cc-kbd']) {
    await expect(page.locator(sel).first()).toHaveCSS('height', '22px')
  }
})

/** Holds the mouse down on a button and returns its computed transform while pressed. */
async function pressedTransform(page: Page, name: string) {
  const button = page.locator('#ds-button').getByRole('button', { name })
  await button.hover()
  await page.mouse.down()
  // Read after the 100 ms press transition has had time to finish.
  await page.waitForTimeout(300)
  const transform = await button.evaluate((el) => getComputedStyle(el).transform)
  await page.mouse.up()
  return { button, transform }
}

test('T03.02 a Button press moves 1px with motion allowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const { transform } = await pressedTransform(page, 'Try me')
  expect(transform).toBe('matrix(1, 0, 0, 1, 0, 1)')
})

test('T03.02 under reduced motion a Button press does not move; colours still fade and spinners turn slowly (negative, QAT03.02-01)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const { button, transform } = await pressedTransform(page, 'Try me')
  expect(transform).toBe('none')
  const transition = await button.evaluate((el) => getComputedStyle(el).transitionProperty)
  expect(transition).toBe('background-color, border-color, color')
  const close = page.locator('#ds-iconbutton').getByRole('button', { name: 'Close' })
  await close.hover()
  await page.mouse.down()
  await page.waitForTimeout(300)
  expect(await close.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
  await page.mouse.up()
  await expect(page.locator('#ds-button .cc-spin').first()).toHaveCSS('animation-duration', '2.4s')
  await expect(page.locator('#ds-iconbutton .cc-btn--spinning .cc-icon')).toHaveCSS('animation-duration', '2.4s')
})

test('T03.02 an overflowing Tag is cut with an ellipsis and keeps its full text in title', async ({ page }) => {
  await open(page)
  const text = page.locator('#ds-tag .cc-tag[title] .cc-tag__text')
  await expect(text).toHaveCSS('text-overflow', 'ellipsis')
  expect(await text.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(page.locator('#ds-tag .cc-tag[title]')).toHaveAttribute('title', 'docs/architecture/decisions/CLAUDE.md')
})
