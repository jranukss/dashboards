import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Every page and the /__ds gallery, in light and dark, with no axe violations. Later tickets add their routes here.
const routes = ['/__ds', '/']

for (const route of routes) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T03.01 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
      test.slow(route === '/__ds')
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      // Keep tests away from the prototype's API, which reads ~/.claude and writes data/ (R-Q-3).
      await page.route('**/api/**', (r) => r.abort())
      await page.goto(route)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.evaluate(() => document.fonts.ready)
      // The gallery shows each panel in several states, so one landmark name repeats there; a real page has each once (T13.02 checks that).
      const results = await (route === '/__ds' ? new AxeBuilder({ page }).disableRules(['landmark-unique']) : new AxeBuilder({ page })).analyze()
      expect(results.violations).toEqual([])
    })
  }
}

// TR-005: NavItem and Tabs names start with their visible text; no rule is excluded, label-content-name-mismatch included.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.11 axe on the NavItem and Tabs gallery sections in ${colorScheme} has no violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.route('**/api/**', (r) => r.abort())
    await page.goto('/__ds')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.getByRole('link', { name: 'Playground 5 open tasks' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Due dates 2 due today or overdue' }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Board 5 open tasks' })).toBeVisible()
    for (const section of ['#ds-navitem', '#ds-tabs']) {
      const results = await new AxeBuilder({ page }).include(section).analyze()
      expect(results.violations, section).toEqual([])
    }
  })
}
