import { expect, type Page } from '@playwright/test'

/**
 * Gets a page into a settled state before axe reads colours: the scheme and reduced motion are emulated
 * before `open` navigates, then the theme must be applied and the fonts loaded (BUG-038). No transition
 * runs on body or html and reduced motion is on, so the theme attribute is enough to know colours are final.
 */
export async function readyForAxe(page: Page, colorScheme: 'light' | 'dark', open: () => Promise<unknown>) {
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
  await open()
  await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
  await page.evaluate(() => document.fonts.ready)
}
