/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.06 molecules. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['taskcard', 'chatmessage', 'toast']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.06 card molecule sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.06 Tab goes title, grip, action on a TaskCard; Enter opens the Move menu and Space starts a drag, not the menu', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article', { hasText: 'Send the proposal to Acme' })
  const title = card.getByRole('button', { name: 'Send the proposal to Acme, In progress, due Oct 24, Medium priority' })
  const grip = card.getByRole('button', { name: 'Move Send the proposal to Acme' })
  const action = card.getByRole('button', { name: 'Open conversation: Send the proposal to Acme' })

  await title.focus()
  await page.keyboard.press('Tab')
  await expect(grip).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(action).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(grip).toBeFocused()

  await page.keyboard.press('Space')
  await expect(grip).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('#ds-taskcard')).toContainText('last call: onGripKeyDown called')

  await page.keyboard.press('Enter')
  await expect(grip).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('menu', { name: 'Move Send the proposal to Acme' }).getByRole('menuitem', { name: 'Move to top' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#ds-taskcard')).toContainText('last call: onMove called: Move to top')
  await expect(grip).toBeFocused()
})

test('T03.06 the focus ring goes around the whole TaskCard when the title has focus', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article', { hasText: 'Send the proposal to Acme' })
  await card.getByRole('button', { name: /^Send the proposal to Acme,/ }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(card).toHaveCSS('outline-style', 'solid')
  await expect(card).toHaveCSS('outline-width', '2px')
  await expect(card.getByRole('button', { name: /^Send the proposal to Acme,/ })).toHaveCSS('outline-style', 'none')
  for (const name of [/^Move /, /^Open conversation:/]) {
    await card.getByRole('button', { name }).focus()
    await expect(card.getByRole('button', { name })).toHaveCSS('outline-width', '2px')
  }
})

test('T03.06 clicking anywhere on the card body hits the title button', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article', { hasText: 'Send the proposal to Acme' })
  // The gallery pins one Move menu open; close it so its fixed list does not cover this card.
  await page.getByRole('button', { name: 'Move Review the billing PR' }).first().focus()
  await page.keyboard.press('Escape')
  await card.scrollIntoViewIfNeeded()
  const meta = (await card.locator('.cc-task__meta').boundingBox())!
  await page.mouse.click(meta.x + meta.width - 4, meta.y + meta.height / 2)
  await expect(page.locator('#ds-taskcard')).toContainText('last call: onOpen called')
})

test('T03.06 the read-only TaskCard has no grip and no action button (negative)', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article.cc-task--readonly')
  await expect(card.getByRole('button')).toHaveCount(1)
  await expect(card.getByRole('button', { name: /^Move / })).toHaveCount(0)
})

test('T03.06 the Toast roles: warning is an alert, the others are status, and none takes focus', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ds-toast [role="alert"]')).toHaveCount(1)
  await expect(page.locator('#ds-toast [role="status"]')).toHaveCount(5)
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
})

test('T03.06 a late TaskCard date is red with an alert icon', async ({ page }) => {
  await open(page)
  const due = page.locator('#ds-taskcard .cc-task__due--late').first()
  await expect(due).toContainText('2 d late')
  await expect(due.locator('svg')).toHaveCount(1)
})

test('T03.06 the card sections fit a 360 px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const sel of ['#ds-taskcard .cc-task', '#ds-chatmessage .cc-msg', '#ds-toast .cc-toast']) {
    for (const el of await page.locator(sel).all()) {
      const box = (await el.boundingBox())!
      expect(box.x + box.width, sel).toBeLessThanOrEqual(360)
    }
  }
})

test('T03.06 under reduced motion nothing in the card sections animates except the loading spinner (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const animated = await page.evaluate((ids) =>
    ids.flatMap((s) =>
      Array.from(document.querySelectorAll(`#ds-${s} *`))
        .filter((el) => getComputedStyle(el).animationName !== 'none' && !el.classList.contains('cc-spin'))
        .map((el) => el.className),
    ),
    sections,
  )
  expect(animated).toEqual([])
})

test('T03.06 the open Move menu is not clipped by the card', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article', { hasText: 'Review the billing PR' }).first()
  await card.scrollIntoViewIfNeeded()
  const list = page.getByRole('menu', { name: 'Move Review the billing PR' })
  await expect(list).toBeVisible()
  await expect(card.getByRole('menu')).toHaveCount(0)
  const last = list.getByRole('menuitem', { name: 'Move to In review' })
  expect(await last.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el || el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })).toBe(true)
})

test('T03.06 a long title and a long question stop at 3 lines with an ellipsis (product TaskCard.md)', async ({ page }) => {
  await open(page)
  const card = page.locator('#ds-taskcard article', { hasText: 'Migrate every customer account' }).first()
  for (const sel of ['.cc-task__titletext', '.cc-task__questiontext']) {
    const lines = await card.locator(sel).evaluate((el) => {
      const cs = getComputedStyle(el)
      const content = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      return { lines: Math.round(content / parseFloat(cs.lineHeight)), clipped: el.scrollHeight > el.clientHeight + 1 }
    })
    expect(lines, sel).toEqual({ lines: 3, clipped: true })
  }
})
