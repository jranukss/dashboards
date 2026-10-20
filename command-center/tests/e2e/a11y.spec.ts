import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Every page and the /__ds gallery, in light and dark, with no axe violations. Later tickets add their routes here.
const routes = ['/__ds']

for (const route of routes) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T03.01 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      // Keep tests away from the prototype's API, which reads ~/.claude and writes data/ (R-Q-3).
      await page.route('**/api/**', (r) => r.abort())
      await page.goto(route)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    })
  }
}
