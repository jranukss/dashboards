/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.04 molecules. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['field', 'segmented', 'swatchgroup', 'combobox', 'menu', 'tabs', 'navitem']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.04 molecule sections in ${colorScheme} have no axe violations`, async ({ page }) => {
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

test('T03.04 Segmented: Right moves and selects, and Tab leaves the group in one stop', async ({ page }) => {
  await open(page)
  const group = page.getByRole('radiogroup', { name: 'Priority', exact: true })
  await group.locator('[role="radio"][tabindex="0"]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(group.getByRole('radio', { name: 'High' })).toBeFocused()
  await expect(group.getByRole('radio', { name: 'High' })).toBeChecked()
  await page.keyboard.press('Tab')
  expect(await group.evaluate((el) => el.contains(document.activeElement))).toBe(false)
})

test('T03.04 SwatchGroup: arrows move and select inside one Tab stop', async ({ page }) => {
  await open(page)
  const group = page.locator('#ds-swatchgroup').getByRole('radiogroup', { name: 'Color', exact: true })
  const stop = group.locator('[role="radio"][tabindex="0"]')
  await expect(stop).toHaveCount(1)
  await stop.focus()
  await page.keyboard.press('ArrowRight')
  await expect(group.locator('[role="radio"][tabindex="0"]')).toBeFocused()
  await expect(group.locator('[role="radio"][aria-checked="true"]')).toBeFocused()
})

test('T03.04 Combobox: text that matches nothing shows "No project matches" and Escape closes it (AC 6)', async ({ page }) => {
  await open(page)
  const box = page.locator('#ds-cb-closed')
  await box.fill('zzz')
  await expect(page.locator('#ds-cb-closed-list').getByText('No project matches')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(box).toHaveAttribute('aria-expanded', 'false')
  await expect(box).toHaveValue('zzz')
  await expect(page.locator('#ds-cb-closed-list')).toHaveCount(0)
})

test('T03.04 Combobox with 40 options keeps the active option inside the scrolled list', async ({ page }) => {
  await open(page)
  await page.getByRole('combobox', { name: 'Project (40)', exact: true }).focus()
  for (let i = 0; i < 31; i++) await page.keyboard.press('ArrowDown')
  const active = page.locator('#ds-cb-many-list .cc-combo__opt--active')
  await expect(active).toHaveText('Project 31')
  const visible = await page.locator('#ds-cb-many-list').evaluate((list) => {
    const row = list.querySelector('.cc-combo__opt--active') as HTMLElement
    return list.scrollTop > 0 && row.offsetTop >= list.scrollTop && row.offsetTop + row.offsetHeight <= list.scrollTop + list.clientHeight
  })
  expect(visible).toBe(true)
})

test('T03.15 one Tab leaves a scrolling Combobox', async ({ page }) => {
  await open(page)
  const box = page.getByRole('combobox', { name: 'Project (40)', exact: true })
  await box.focus()
  await page.keyboard.press('ArrowDown')
  await expect(box).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Tab')
  await expect(box).toHaveAttribute('aria-expanded', 'false')
  const onListbox = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'listbox')
  expect(onListbox).toBe(false)
  await expect(box).not.toBeFocused()
})

test('T03.04 Menu: Enter opens on the first item, Down twice moves, Escape returns focus to the button', async ({ page }) => {
  await open(page)
  const button = page.getByRole('button', { name: 'Weekly options' })
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  const menu = page.getByRole('menu', { name: 'Weekly options' })
  await expect(menu.getByRole('menuitem', { name: 'Pending' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('menuitem', { name: 'Delete task' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
})

test('T03.04 Segmented options, Menu items and NavItems are 44 px tall and show a 2 px focus ring', async ({ page }) => {
  await open(page)
  const targets = [
    page.locator('#ds-segmented').getByRole('radio', { name: 'Medium' }).first(),
    page.locator('#ds-navitem').getByRole('link', { name: 'Home' }),
    page.locator('#ds-tabs').getByRole('tab', { name: /Open/ }),
    page.getByRole('button', { name: 'Weekly options' }),
  ]
  for (const t of targets) {
    await t.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(t).toBeFocused()
    await expect(t).toHaveCSS('outline-style', 'solid')
    await expect(t).toHaveCSS('outline-width', '2px')
    expect((await t.boundingBox())!.height).toBe(44)
  }
  expect((await page.getByRole('menuitem', { name: 'Pending' }).first().boundingBox())!.height).toBe(44)
})

test('T03.04 Segmented options fill the width below 400 px (360 px viewport)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  const seg = page.getByRole('radiogroup', { name: 'Runs in' })
  const parent = await seg.evaluate((el) => el.parentElement!.getBoundingClientRect().width)
  expect((await seg.boundingBox())!.width).toBe(parent)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('T03.04 a long NavItem name is cut with an ellipsis and keeps its full name in title', async ({ page }) => {
  await open(page)
  const label = page.locator('#ds-navitem .cc-nav[title] .cc-nav__label')
  await expect(label).toHaveCSS('text-overflow', 'ellipsis')
  expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})

test('T03.04 an overdue NavItem count is red and carries an alert icon, not colour alone', async ({ page }) => {
  await open(page)
  const red = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--danger)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })
  const meta = page.locator('#ds-navitem .cc-nav__meta--danger').first()
  await expect(meta).toHaveCSS('color', red)
  await expect(meta.locator('svg')).toHaveCount(1)
})

test('T03.04 the Field error is an alert linked to its control', async ({ page }) => {
  await open(page)
  const input = page.locator('#ds-f-invalid')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription(/Shown in the sidebar\s*Give the project a name\./)
  await expect(page.locator('#ds-f-invalid-error')).toHaveAttribute('role', 'alert')
})

test('T03.04 under reduced motion nothing in the molecule sections animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const animated = await page.evaluate((ids) =>
    ids.flatMap((s) => Array.from(document.querySelectorAll(`#ds-${s} *`)).filter((el) => getComputedStyle(el).animationName !== 'none').map((el) => el.className)),
    sections,
  )
  expect(animated).toEqual([])
})
