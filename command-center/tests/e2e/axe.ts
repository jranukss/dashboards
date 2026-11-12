import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/**
 * The axe run every real page and overlay state uses (T13.02 AC 6): axe's default rules, which cover every
 * wcag2a and wcag2aa rule that is still current, and none turned off. `target-size` (WCAG 2.5.8, wcag22aa)
 * is off by default in axe, so it is turned on. Only the /__ds gallery, which repeats panels on one page,
 * builds its own run.
 */
export function realPageAxe(page: Page): AxeBuilder {
  return new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } })
}
