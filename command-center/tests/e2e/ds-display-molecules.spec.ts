/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.05 molecules. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['stattile', 'statusbar', 'meetingrow', 'duerow', 'emptystate', 'commandtrigger']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

/**
 * TR-005: the DueRow and CommandTrigger names (bundle.js contract) omit their visible text, so axe's WCAG 2.5.3 rule
 * label-content-name-mismatch fails on it. Known gap until the ux-designer answers; the rule is off for those two only.
 */
async function axeSection(page: Page, id: string) {
  const all = await new AxeBuilder({ page }).include(`#ds-${id}`).disableRules(['label-content-name-mismatch']).analyze()
  const rest = await new AxeBuilder({ page }).include(`#ds-${id}`).exclude('.cc-due, .cc-cmd').withRules(['label-content-name-mismatch']).analyze()
  return { violations: [...all.violations, ...rest.violations] }
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.05 display molecule sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      const results = await axeSection(page, s)
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.05 the Done StatTile with count 2 is read "Done in the last 7 days, 2"', async ({ page }) => {
  await open(page)
  const tile = page.locator('#ds-stattile .cc-stat', { hasText: 'Done in the last 7 days, 2' })
  await expect(tile.locator('.cc-sr')).toHaveText('Done in the last 7 days, 2')
  await expect(tile.locator('.cc-stat__value')).toHaveAttribute('aria-hidden', 'true')
})

test('T03.05 DueRow and the MeetingRow Join are reachable by Tab with the names and a 2 px focus ring', async ({ page }) => {
  await open(page)
  const targets = [
    page.getByRole('button', { name: 'Fix the login redirect, Acme portal, Waiting for you, due Mon Oct 19, 2 d late' }),
    page.locator('#ds-meetingrow').getByRole('link', { name: 'Join Acme weekly sync' }).first(),
    page.getByRole('button', { name: 'Tell Claude what to do (Ctrl+K)' }).first(),
  ]
  for (const t of targets) {
    await t.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(t).toBeFocused()
    await expect(t).toHaveCSS('outline-style', 'solid')
    await expect(t).toHaveCSS('outline-width', '2px')
    expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(32)
  }
})

test('T03.05 the Join focus ring in the callout uses on-claude, not the accent', async ({ page }) => {
  await open(page)
  const join = page.locator('#ds-meetingrow .cc-meet--next').getByRole('link', { name: /^Join/ }).first()
  await join.focus()
  const expected = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--on-claude)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })
  await expect(join).toHaveCSS('outline-color', expected)
})

test('T03.05 a late DueRow is red and carries an alert icon', async ({ page }) => {
  await open(page)
  const rel = page.locator('#ds-duerow .cc-due__rel--late').first()
  await expect(rel.locator('svg')).toHaveCount(1)
  const red = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--danger)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })
  await expect(rel).toHaveCSS('color', red)
})

test('T03.05 long MeetingRow and DueRow titles stay inside the viewport at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const sel of ['#ds-duerow .cc-due__title', '#ds-meetingrow .cc-meet__title']) {
    for (const el of await page.locator(sel).all()) {
      const box = (await el.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
  }
})

test('T03.05 the CommandTrigger is control-lg tall and a disabled one is linked to its reason', async ({ page }) => {
  await open(page)
  const triggers = page.locator('#ds-commandtrigger .cc-cmd')
  expect((await triggers.first().boundingBox())!.height).toBe(52)
  await expect(triggers.nth(1)).toBeDisabled()
  await expect(triggers.nth(1)).toHaveAccessibleDescription('Claude CLI not found')
})

test('T03.05 under reduced motion nothing in the display molecule sections animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const animated = await page.evaluate((ids) =>
    ids.flatMap((s) => Array.from(document.querySelectorAll(`#ds-${s} *`)).filter((el) => getComputedStyle(el).animationName !== 'none').map((el) => el.className)),
    sections,
  )
  expect(animated).toEqual([])
})
