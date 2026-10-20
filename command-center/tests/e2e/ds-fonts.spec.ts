/// <reference lib="dom" />
import { expect, test } from '@playwright/test'

test('T03.01 the gallery renders the self-hosted fonts with Google Fonts blocked', async ({ page }) => {
  const googleRequests: string[] = []
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => {
    googleRequests.push(route.request().url())
    return route.abort()
  })
  await page.goto('/__ds')
  await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  const families = { 'Bricolage Grotesque': 'Bricolage Grotesque Variable', Geist: 'Geist Variable', 'Geist Mono': 'Geist Mono Variable' }
  for (const [family, face] of Object.entries(families)) {
    const sample = page.locator(`[data-font="${family}"]`).first()
    const used = await sample.evaluate((el) => getComputedStyle(el).fontFamily)
    expect(used.split(',')[0].replace(/["']/g, '').trim(), `first family for ${family}`).toBe(face)
    const loaded = await sample.evaluate(
      (el, f) => {
        const s = getComputedStyle(el)
        return document.fonts.check(`${s.fontWeight} ${s.fontSize} "${f}"`, el.textContent ?? '') &&
          [...document.fonts].some((ff) => ff.family.replace(/["']/g, '') === f && ff.status === 'loaded')
      },
      face,
    )
    expect(loaded, `${face} loaded from the app`).toBe(true)
  }
  expect(googleRequests).toEqual([])
})
