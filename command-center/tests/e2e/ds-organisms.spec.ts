/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds gallery sections for the T03.07 organisms. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['sidebar', 'pageheader', 'projectcard', 'banner']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.07 organism sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, () => open(page))
    for (const s of sections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.07 only the first Sidebar and the first Breadcrumb are live; the repeats are inert so each landmark name is unique', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ds-sidebar .ds-gallery__sidebars:not([inert])')).toHaveCount(1)
  await expect(page.locator('#ds-sidebar .ds-gallery__sidebars[inert]')).toHaveCount(3)
  expect(await page.locator('#ds-pageheader nav[aria-label="Breadcrumb"]').evaluateAll((navs) => navs.filter((n) => !n.closest('[inert]')).length)).toBe(1)
})

test('T03.07 PageHeader: one h1 inside each header, a Breadcrumb nav with an ol whose last item is aria-current="page"', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ds-pageheader h1').first()).toBeVisible()
  const headers = page.locator('#ds-pageheader header')
  expect(await headers.count()).toBeGreaterThanOrEqual(5)
  for (const header of await headers.all()) {
    await expect(header.locator('h1')).toHaveCount(1)
  }
  const crumbs = page.locator('#ds-pageheader nav[aria-label="Breadcrumb"]').first()
  await expect(crumbs.locator('ol > li')).toHaveCount(3)
  await expect(crumbs.locator('ol > li').last().locator('[aria-current="page"]')).toHaveText('Playground')
  await expect(crumbs.locator('[aria-current]')).toHaveCount(1)
})

test('T03.07 the Sidebar Archived projects disclosure flips aria-expanded and shows the list', async ({ page }) => {
  await open(page)
  const toggle = page.locator('#ds-sidebar .ds-gallery__sidebars:not([inert])').getByRole('button', { name: /^Archived projects/ })
  await toggle.scrollIntoViewIfNeeded()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#ds-sidebar .ds-gallery__sidebars:not([inert])').getByRole('link', { name: 'Initech reports' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('T03.07 the Sidebar is reachable in order by Tab, every control has a visible focus ring, and counts are read with their meaning', async ({ page }) => {
  await open(page)
  const side = page.locator('#ds-sidebar .ds-gallery__sidebars:not([inert])')
  const first = side.getByRole('link', { name: 'Home' })
  await first.focus()
  for (const name of ['Due dates 2 due today or overdue', 'General tasks 3 open tasks', 'Weekly sync notes', 'Acme portal 5 open tasks']) {
    await page.keyboard.press('Tab')
    const link = side.getByRole('link', { name })
    await expect(link).toBeFocused()
    expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none')).toBe(true)
  }
  await expect(side.getByRole('link', { name: 'Acme portal 5 open tasks' })).toHaveAttribute('aria-current', 'page')
})

test('T03.07 the Sidebar scrolls when there are many projects, and a long name is cut with an ellipsis', async ({ page }) => {
  await open(page)
  const rail = page.locator('.ds-gallery__rail--scroll')
  await rail.scrollIntoViewIfNeeded()
  expect(await rail.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  const label = rail.locator('.cc-nav__label', { hasText: 'Customer single sign-on' })
  expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis')).toBe(true)
})

test('T03.07 a long PageHeader path ends in an ellipsis with the full path in the tooltip, and a long title wraps', async ({ page }) => {
  await open(page)
  const path = page.locator('#ds-pageheader .cc-head__path', { hasText: 'command-center-playground-with-a-long-folder-name' })
  expect(await path.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis')).toBe(true)
  expect(await path.getAttribute('title')).toContain('command-center-playground-with-a-long-folder-name')
  const title = page.locator('#ds-pageheader h1', { hasText: 'Customer single sign-on' })
  expect(await title.evaluate((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5)).toBe(true)
})

test('T03.07 the PageHeader puts the actions below the title in a viewport under 640 px, and beside it otherwise (TR-013)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  const head = page.locator('#ds-pageheader .ds-gallery__heads--narrow header')
  const [h1, actions] = [(await head.locator('h1').boundingBox())!, (await head.locator('.cc-head__actions').boundingBox())!]
  expect(actions.y).toBeGreaterThanOrEqual(h1.y + h1.height)
  await page.setViewportSize({ width: 1280, height: 800 })
  const wide = page.locator('#ds-pageheader .ds-gallery__heads--narrow header')
  const beside = [(await wide.locator('h1').boundingBox())!, (await wide.locator('.cc-head__actions').boundingBox())!]
  expect(beside[1].y).toBeLessThan(beside[0].y + beside[0].height)
})

test('T03.07 ProjectCard links are named by name, folder and summary; the long path keeps its tooltip', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('link', { name: 'Acme portal clients\\acme-portal 1 in progress · 1 waiting for you · 2 in review · 3 pending' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Fresh start code\\fresh-start No tasks yet' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Shipped code\\shipped All done' })).toBeVisible()
  const path = page.locator('#ds-projectcard .cc-proj__path[title*="command-center-playground"]')
  expect(await path.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(page.locator('#ds-projectcard [aria-busy="true"]')).toHaveCount(1)
})

test('T03.07 warnings are alerts and the other banners are statuses; only the one-time notice has Close', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ds-banner [role="alert"]')).toHaveCount(3)
  await expect(page.locator('#ds-banner [role="status"]')).toHaveCount(2)
  await expect(page.locator('#ds-banner').getByRole('button', { name: 'Close notice' })).toHaveCount(1)
})

test('T03.07 the organism sections fit a 360 px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const sel of ['#ds-pageheader header', '#ds-projectcard .cc-proj', '#ds-banner .cc-banner']) {
    for (const el of await page.locator(sel).all()) {
      const box = (await el.boundingBox())!
      expect(box.x + box.width, sel).toBeLessThanOrEqual(360)
    }
  }
})

test('T03.07 under reduced motion nothing in the organism sections animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const animated = await page.evaluate((ids) =>
    ids.flatMap((s) =>
      Array.from(document.querySelectorAll(`#ds-${s} *`))
        .filter((el) => getComputedStyle(el).animationName !== 'none')
        .map((el) => el.className),
    ),
    sections,
  )
  expect(animated).toEqual([])
})

test('T06.04 a Menu inside the Drawer draws its list inside the dialog', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Open drawer' }).click()
  const drawer = page.locator('[role="dialog"][aria-modal="true"]')
  const trigger = drawer.getByRole('button', { name: 'More actions' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu', { name: 'More actions' })
  await expect(menu).toBeVisible()
  // The list is a descendant of the aria-modal drawer, so it is in the dialog's accessibility tree.
  expect(await menu.evaluate((el) => !!el.closest('[role="dialog"][aria-modal="true"]'))).toBe(true)
  await expect(drawer.getByRole('menuitem')).toHaveCount(3)
  await expect(menu.getByRole('menuitem', { name: 'Copy link' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('menuitem', { name: 'Copy title' })).toBeFocused()
  // Escape closes the Menu only.
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(drawer).toBeVisible()
  await expect(trigger).toBeFocused()
})
