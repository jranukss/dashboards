import { expect, test } from '@playwright/test'

test('T01.01 smoke loads /', async ({ page }) => {
  // The prototype's API reads ~/.claude and writes data/; keep tests away from both (R-Q-3).
  await page.route('**/api/**', (route) => route.abort())
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  await expect(page).toHaveTitle('Command Center')
})
