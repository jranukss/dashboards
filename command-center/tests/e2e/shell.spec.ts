import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// Each store has its own server on fixture data (R-Q-3): `default` is Juan's four projects, `empty` has none.
type Run = Awaited<ReturnType<typeof startFixtureServer>>
const runs: Record<string, Run> = {}

test.beforeAll(async () => {
  test.setTimeout(120_000)
  for (const name of ['default', 'empty']) runs[name] = await startFixtureServer(name)
})

test.afterAll(async () => {
  for (const run of Object.values(runs)) await run.stop()
})

test('T04.01 sidebar lists projects alphabetically with counts', async ({ page }) => {
  await page.goto(`${runs.default.url}/`)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Playground 10 open tasks' })).toBeVisible()
  const projects = nav.locator('a[href^="/projects/"]')
  await expect(projects).toHaveText(['Acme Portal 0 open tasks', 'Dashboards 2 open tasks', 'Playground 10 open tasks'])

  // Old Site is archived: only under the disclosure, faded, with no count.
  await expect(nav.getByRole('link', { name: /Old Site/ })).toHaveCount(0)
  const archived = nav.getByRole('button', { name: /Archived projects/ })
  await expect(archived).toHaveAttribute('aria-expanded', 'false')
  await archived.click()
  const old = nav.getByRole('link', { name: 'Old Site' })
  await expect(old).toBeVisible()
  await expect(old.locator('.cc-nav__meta')).toHaveCount(0)

  // Playground has a task due yesterday: the Due dates count is red with the alert, and read with its meaning.
  const due = nav.getByRole('link', { name: /^Due dates \d+ due today or overdue$/ })
  await expect(due.locator('.cc-nav__meta--danger')).toBeVisible()
})

test('T04.01 the sidebar navigates without reloading, and opens the archived disclosure on an archived project', async ({ page }) => {
  await page.goto(`${runs.default.url}/`)
  await page.evaluate(() => ((window as unknown as { kept: boolean }).kept = true))
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: /^Dashboards/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
  await expect(nav.getByRole('link', { name: /^Dashboards/ })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboards' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)

  await page.goto(`${runs.default.url}/projects/p-oldsite`)
  await expect(nav.getByRole('button', { name: /Archived projects/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(nav.getByRole('link', { name: 'Old Site' })).toHaveAttribute('aria-current', 'page')
})

test('T04.01 no Archived projects row on an empty store (negative)', async ({ page }) => {
  await page.goto(`${runs.empty.url}/`)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(nav.getByRole('button', { name: /New project/ })).toBeVisible()
  await expect(nav.getByRole('button', { name: /Archived projects/ })).toHaveCount(0)
  await expect(nav.locator('a[href^="/projects/"]')).toHaveCount(0)
})

test('T04.01 the 360 px menu overlay opens from the top bar and closes on Escape and on the scrim', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${runs.default.url}/`)
  const menu = page.getByRole('button', { name: 'Menu' })
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(menu).toBeVisible()
  await expect(nav).toBeHidden()

  await menu.click()
  await expect(nav).toBeVisible()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
  await expect(menu).toBeFocused()

  await menu.click()
  await expect(nav).toBeVisible()
  await page.mouse.click(350, 700)
  await expect(nav).toBeHidden()

  // Choosing a row goes there and closes the overlay.
  await menu.click()
  await nav.getByRole('link', { name: 'General tasks' }).click()
  await expect(page).toHaveURL(/\/general$/)
  await expect(nav).toBeHidden()

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})

test('T04.01 the first Tab stop is Skip to content and it moves focus to main', async ({ page }) => {
  await page.goto(`${runs.default.url}/`)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })).toBeVisible()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main#cc-main')).toBeFocused()
})

for (const [scheme, background] of [
  ['light', 'rgb(244, 245, 247)'],
  ['dark', 'rgb(12, 15, 20)'],
] as const) {
  test(`T04.01 body paints the theme background in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    for (const route of ['/', '/due']) {
      await page.goto(`${runs.empty.url}${route}`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
      const painted = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      expect(painted, route).toBe(background)
    }
  })
}

// The sidebar with projects, a red Due dates count, the archived disclosure open and the status lines, in both themes.
for (const scheme of ['light', 'dark'] as const) {
  test(`T04.01 axe on the loaded shell in ${scheme} has no violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto(`${runs.default.url}/`)
    const nav = page.getByRole('navigation', { name: 'Main' })
    await expect(nav.getByRole('link', { name: 'Playground 10 open tasks' })).toBeVisible()
    await expect(nav.getByRole('link', { name: /^Claude CLI/ })).toBeVisible()
    await nav.getByRole('button', { name: /Archived projects/ }).click()
    await expect(nav.getByRole('link', { name: 'Old Site' })).toBeVisible()
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T04.01 an unknown address shows Page not found inside the shell, and a chosen row in the overlay hands focus to main', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${runs.empty.url}/nowhere`)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click()
  await expect(page.locator('main#cc-main')).toBeFocused()
})

test('T04.04 scrim click returns focus to Menu at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${runs.default.url}/`)
  const menu = page.getByRole('button', { name: 'Menu' })
  await menu.click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await page.mouse.click(350, 400)
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await expect(menu).toBeFocused()
})

test('T04.04 repeated clicks on the current page add no history; another page still pushes', async ({ page }) => {
  await page.goto(`${runs.default.url}/`)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: /Playground/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  const before = await page.evaluate(() => history.length)
  for (let i = 0; i < 5; i++) await nav.getByRole('link', { name: /Playground/ }).click()
  expect(await page.evaluate(() => history.length)).toBe(before)
  await page.goBack()
  await expect(page).toHaveURL(`${runs.default.url}/`)
})

test('T04.04 an unknown address marks no sidebar row current; / marks Home (negative)', async ({ page }) => {
  await page.goto(`${runs.default.url}/nope`)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(0)
  await page.goto(`${runs.default.url}/`)
  await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
})
