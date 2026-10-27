/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.10 Dialog, Drawer and AppShell. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['dialog', 'drawer', 'appshell']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

const inside = (page: Page, selector: string) => page.evaluate((s) => !!document.activeElement?.closest(s), selector)

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.10 Dialog, Drawer and AppShell sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      // The three AppShell frames repeat one page's landmarks; a real page has each once (T13.02 checks that).
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).disableRules(['landmark-unique']).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })

  test(`T03.10 the AppShell frames follow the ${colorScheme} scheme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    for (const frame of page.frames().filter((f) => f.url().includes('shell='))) {
      await expect(frame.locator('html')).toHaveAttribute('data-theme', colorScheme)
    }
  })
}

test('T03.10 the live Dialog: Tab ten times stays inside, Escape closes and focus returns to the opener', async ({ page }) => {
  await open(page)
  const opener = page.getByRole('button', { name: 'Open dialog' })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'Quick task' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Task name' })).toBeFocused()
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    expect(await inside(page, '[role="dialog"][aria-modal="true"]')).toBe(true)
  }
  await page.keyboard.press('Shift+Tab')
  expect(await inside(page, '[role="dialog"][aria-modal="true"]')).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('T03.10 the live Dialog: a scrim click closes it only when nothing was typed (negative first)', async ({ page }) => {
  await open(page)
  const opener = page.getByRole('button', { name: 'Open dialog' })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'Quick task' })
  await dialog.getByRole('textbox', { name: 'Task name' }).fill('Typed text')
  await page.mouse.click(4, 4)
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Task name' })).toHaveValue('Typed text')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await opener.click()
  await expect(dialog.getByRole('textbox', { name: 'Task name' })).toHaveValue('')
  await page.mouse.click(4, 4)
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('T03.10 the live destructive Dialog is an alertdialog and focus starts on Cancel', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Open destructive dialog' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Playground?' })
  await expect(dialog).toHaveAccessibleDescription(/Its 14 tasks are deleted too/)
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
})

test('T03.10 the live Drawer: focus starts on the title heading, Tab stays inside, Escape closes and focus returns to the opener', async ({ page }) => {
  await open(page)
  const opener = page.getByRole('button', { name: 'Open drawer' })
  await opener.click()
  const drawer = page.getByRole('dialog', { name: 'Write onboarding checklist' }).and(page.locator('[aria-modal="true"]'))
  await expect(drawer.getByRole('heading', { name: 'Write onboarding checklist' })).toBeFocused()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(await inside(page, '[role="dialog"][aria-modal="true"]')).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(opener).toBeFocused()
})

test('T03.10 at 360 px the live Dialog is a bottom sheet and the live Drawer is full width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  await page.getByRole('button', { name: 'Open dialog' }).click()
  const dialog = page.getByRole('dialog', { name: 'Quick task' })
  const box = await dialog.boundingBox()
  expect(box && Math.round(box.y + box.height)).toBeLessThanOrEqual(800)
  expect(box && box.y + box.height).toBeGreaterThan(800 - 24)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Open drawer' }).click()
  const drawer = page.locator('.cc-drawer-scrim > .cc-drawer')
  expect((await drawer.boundingBox())?.width).toBeCloseTo(360, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('T03.10 the AppShell frames: wide has no Menu button, narrow has one behind which the sidebar waits (aria-expanded false), open has it expanded', async ({ page }) => {
  await open(page)
  const frame = (s: string) => page.frameLocator(`iframe[title="AppShell, ${s}"]`)
  await expect(frame('wide').getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(frame('wide').getByRole('button', { name: 'Menu' })).toBeHidden()
  await expect(frame('narrow').getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  await expect(frame('narrow').getByRole('navigation', { name: 'Main' })).toBeHidden()
  await expect(frame('open').getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'true')
  await expect(frame('open').getByRole('navigation', { name: 'Main' })).toBeVisible()
})

test('T03.10 AppShell at 360 px: the first Tab stop is "Skip to content", then Menu; the menu opens the sidebar and Escape closes it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds?shell=narrow')
  await expect(page.locator('main#cc-main')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Tab')
  const menu = page.getByRole('button', { name: 'Menu' })
  await expect(menu).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await menu.click()
  await page.mouse.click(350, 700)
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('T03.10 Skip to content moves focus to main and keeps the URL', async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds?shell=wide')
  await expect(page.locator('main#cc-main')).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.locator('main#cc-main')).toBeFocused()
  expect(page.url()).not.toContain('#')
})

test('T03.10 under reduced motion nothing in the overlays animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await page.getByRole('button', { name: 'Open drawer' }).click()
  const drawerAnimations = await page.locator('.cc-drawer-scrim > .cc-drawer').evaluate((el) => getComputedStyle(el).animationName)
  expect(drawerAnimations).toBe('none')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Open dialog' }).click()
  const dialog = await page.locator('.cc-dialog-scrim > .cc-dialog').evaluate((el) => getComputedStyle(el).animationName)
  expect(dialog).toBe('cc-fade-in')
})
