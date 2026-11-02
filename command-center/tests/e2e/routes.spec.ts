import { expect, test } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` fixture store (R-Q-3): its own data folder and server, never Juan's.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterAll(async () => {
  await run.stop()
})

// Home's title is the greeting (T09.01).
const routes: Array<[string, string | RegExp]> = [
  ['/', /^Good (morning|afternoon|evening), Juan$/],
  ['/projects/p-dashboards', 'Dashboards'],
  ['/projects/p-dashboards/context', 'Dashboards'],
  ['/general', 'General tasks'],
  ['/due', 'Due dates'],
  ['/notebooks/weekly-sync', 'Weekly sync notes'],
  ['/settings', 'Settings'],
  ['/nope', 'Page not found'],
]

test('T05.10 every route renders under the data router', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  for (const [url, title] of routes) {
    await page.goto(`${run.url}${url}`)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  }
  await page.goto(`${run.url}/__ds`)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  expect(problems).toEqual([])
})

test('T05.10 a link inside the app moves without reloading the page', async ({ page }) => {
  await page.goto(`${run.url}/`)
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Settings/ }).click()
  await expect(page).toHaveURL(`${run.url}/settings`)
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
})
