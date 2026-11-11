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

test('T04.05 when the server drops while Undo has focus, Undo keeps focus and describes why (T13.07), not BODY', async ({ page }) => {
  test.setTimeout(120_000)
  const run = await startFixtureServer('default')
  try {
    await page.goto(`${run.url}/__ds`)
    const queue = page.locator('#ds-toast-queue')
    await queue.scrollIntoViewIfNeeded()
    await queue.getByRole('button', { name: 'Deleted task, Undo', exact: true }).focus()
    await page.keyboard.press('Enter')
    const undo = page.locator('.cc-toast-region').getByRole('button', { name: 'Undo' })
    for (let i = 0; i < 80 && !(await undo.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(undo).toBeFocused()
    await run.stop()
    await expect(undo).toBeDisabled({ timeout: 30_000 })
    // Undo is aria-disabled, not natively disabled (T13.07): it keeps focus and says why.
    await expect(undo).toBeFocused()
    await expect(undo).toHaveAccessibleDescription("Can't save: Command Center's server isn't reachable.")
  } finally {
    await run.stop().catch(() => {})
  }
})
