/// <reference lib="dom" />
import { expect, test } from '@playwright/test'

test('T03.01 System follows the emulated colour scheme without a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/__ds')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')
  // A marker on window survives only if the page is not reloaded.
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.cc-root')).toHaveCSS('background-color', 'rgb(12, 15, 20)')
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
})

test('T03.01 Light stays light when the OS is dark (negative)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/__ds')
  await page.getByRole('radio', { name: 'Light' }).check()
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('.cc-root')).toHaveCSS('background-color', 'rgb(244, 245, 247)')
})
