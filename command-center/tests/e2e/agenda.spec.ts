import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The `default` store's calendar cache (1 minute old): Design review, started 10 minutes ago, with a join link, 3 attendees;
// Client check-in in 25 minutes with a join link; Planning in 3 hours, no join link. The stub claude answers a refresh
// (CC_STUB_CALENDAR), and the apps are never given a real calendar (R-Q-3).
let ok: Awaited<ReturnType<typeof startFixtureServer>>
let failing: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  test.setTimeout(120_000)
  ok = await startFixtureServer('default')
  failing = await startFixtureServer('default', undefined, { CC_STUB_CALENDAR: 'error' })
})

test.afterAll(async () => {
  await ok.stop()
  await failing.stop()
})

const agenda = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Rest of today' })

test('T09.05 the meeting in progress reads Now with Join, then the one in 25 min, in start order (AC 2)', async ({ page }) => {
  await page.goto(`${ok.url}/`)
  const panel = agenda(page)
  const callout = panel.locator('.cc-meet--next')
  await expect(callout).toContainText('Now')
  await expect(callout).toContainText('Design review')
  await expect(callout.getByRole('link', { name: 'Join Design review' })).toHaveAttribute('href', 'https://meet.example.test/fixture-design-review')
  await expect(panel.locator('.cc-meet')).toHaveCount(3)
  await expect(panel.locator('.cc-meet__title')).toHaveText(['Design review', 'Client check-in', 'Planning'])
  await expect(page.getByText('Next meeting now')).toBeVisible()
  await expect(page.locator('.cc-side__status').getByText('Google Calendar via connector')).toBeVisible()
})

test('T09.05 next meeting in 25 min: header, callout and Join (AC 1, AC 4)', async ({ page }) => {
  // Only the 25-minute meeting is left in the state the page reads. The fixture clock started when the server did, so the minutes are not matched exactly (agendaView.test.ts does).
  await page.route('**/api/state', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.store.calendar.events = body.store.calendar.events.slice(1)
    await route.fulfill({ response, json: body })
  })
  await page.goto(`${ok.url}/`)
  const panel = agenda(page)
  await expect(page.getByText(/Next meeting in \d+ min$/)).toBeVisible()
  const callout = panel.locator('.cc-meet--next')
  await expect(callout).toContainText('Client check-in')
  await expect(callout).toContainText(/in \d+ min/)
  const join = callout.getByRole('link', { name: 'Join Client check-in' })
  await expect(join).toHaveAttribute('href', 'https://meet.example.test/fixture-check-in')
  await expect(join).toHaveAttribute('target', '_blank')
  // A meeting without a join link has no Join.
  await expect(panel.getByRole('link', { name: /^Join Planning/ })).toHaveCount(0)
  await expect(panel.getByRole('link')).toHaveCount(1)
})

test('T09.05 Refresh calendar is busy while it runs, then reads "updated just now"', async ({ page }) => {
  await page.route('**/api/calendar/refresh', async (route) => {
    await new Promise((r) => setTimeout(r, 800))
    await route.continue()
  })
  await page.goto(`${ok.url}/`)
  const panel = agenda(page)
  await expect(panel.getByText(/^From Google Calendar · updated [0-9]+ min ago · refreshes every 10 min$/)).toBeVisible()
  const refresh = panel.getByRole('button', { name: 'Refresh calendar' })
  await refresh.click()
  await expect(refresh).toHaveAttribute('aria-busy', 'true')
  await expect(panel).toHaveAttribute('aria-busy', 'true')
  await expect(panel.getByText('From Google Calendar · updated just now · refreshes every 10 min')).toBeVisible()
  await expect(refresh).not.toHaveAttribute('aria-busy', 'true')
  // Focus stays on the button through the refresh.
  await expect(refresh).toBeFocused()
})

test('T09.05 a failed refresh keeps the meetings, says last updated and shows no dialog (AC 3)', async ({ page }) => {
  await page.goto(`${failing.url}/`)
  const panel = agenda(page)
  await panel.getByRole('button', { name: 'Refresh calendar' }).click()
  await expect(panel.getByText(/^Couldn't refresh from Google Calendar · last updated \d\d:\d\d$/)).toBeVisible()
  await expect(panel.locator('.cc-meet__title')).toHaveText(['Design review', 'Client check-in', 'Planning'])
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByText('Google Calendar unavailable · last updated')).toBeVisible()
})

test('T09.05 no prep text or prep action anywhere on Home (AC 5)', async ({ page }) => {
  await page.goto(`${ok.url}/`)
  await expect(agenda(page).locator('.cc-meet')).toHaveCount(3)
  await expect(page.getByRole('main')).not.toContainText(/prep/i)
  await expect(page.getByRole('button', { name: /prep/i })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /prep/i })).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T09.05 a11y / with meetings in ${colorScheme} has no axe violations`, async ({ page }) => {
    await readyForAxe(page, colorScheme, async () => {
      await page.goto(`${ok.url}/`)
    })
    await expect(agenda(page).locator('.cc-meet--next')).toBeVisible()
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}
