import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

test('T04.03 the banner shows while the server is down and goes away when it is back', async ({ page }) => {
  test.setTimeout(120_000)
  const run = await startFixtureServer('default')
  let again: Awaited<ReturnType<typeof startFixtureServer>> | undefined
  try {
    await page.goto(`${run.url}/`)
    const banner = page.getByRole('alert')
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ })).toBeVisible()
    await expect(banner).toHaveCount(0)
    const loadedAt = new Date()

    await run.stop()
    await expect(banner).toHaveText(/^Can't reach Command Center's server\. Showing the last data loaded at \d\d:\d\d\.$/, { timeout: 20_000 })
    // The time is the last load, in this computer's 24-hour clock (within a minute of when the page loaded).
    const shown = (await banner.textContent())!.match(/(\d\d):(\d\d)\.$/)!
    const minutes = Number(shown[1]) * 60 + Number(shown[2])
    const expected = loadedAt.getHours() * 60 + loadedAt.getMinutes()
    expect(Math.min(Math.abs(minutes - expected), 1440 - Math.abs(minutes - expected))).toBeLessThanOrEqual(2)
    await expect(banner.getByRole('button')).toHaveCount(0)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    again = await startFixtureServer('default', Number(new URL(run.url).port))
    await expect(banner).toHaveCount(0, { timeout: 30_000 })
  } finally {
    await again?.stop()
    await run.stop().catch(() => {})
  }
})
