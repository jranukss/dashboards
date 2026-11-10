import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { statusCounts } from '../../shared/counts.ts'
import { STATUSES, STATUS_LABEL } from '../../shared/status.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The `default` store: Playground (2 waiting), Dashboards, Acme Portal (no tasks), the archived Old Site, and general tasks.
// The `empty` store has nothing at all (R-DATA-8).
let full: Awaited<ReturnType<typeof startFixtureServer>>
let empty: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  test.setTimeout(120_000)
  full = await startFixtureServer('default')
  empty = await startFixtureServer('empty')
})

test.afterAll(async () => {
  await full.stop()
  await empty.stop()
})

const tileName = (status: (typeof STATUSES)[number]) => (status === 'done' ? 'Done in the last 7 days' : STATUS_LABEL[status])

test('T09.01 header counts two questions and the Waiting tile agrees', async ({ page }) => {
  await page.goto(`${full.url}/`)
  await expect(page.getByText('Claude has 2 questions for you')).toBeVisible()
  await expect(page.locator('.cc-head__meta .cc-live--waiting')).toHaveCount(1)
  const waiting = page.locator('.cc-stat', { hasText: 'Waiting for you, 2' })
  await expect(waiting.locator('.cc-stat__value')).toHaveText('02')
  // The header says what the tiles say, and the Playground card says it too.
  await expect(page.getByRole('main').getByRole('link', { name: /^Playground .*2 waiting/ })).toBeVisible()
})

test('T09.01 the tiles equal the shared counts, and Done · 7 days leaves out the old Done tasks (also general tasks count)', async ({ page }) => {
  await page.goto(`${full.url}/`)
  const counts = statusCounts(await full.state(), 'all')
  // The fixture has a general task done recently and Playground tasks done 8 days ago: they differ from "all time".
  for (const status of STATUSES) {
    await expect(page.locator('.cc-stat', { hasText: `${tileName(status)}, ${counts[status]}` }).locator('.cc-stat__value')).toHaveText(String(counts[status]).padStart(2, '0'))
  }
  await expect(page.getByText('Done · 7 days', { exact: true })).toBeVisible()
  const state = await full.state()
  expect(state.tasks.some((t) => t.projectId === undefined && t.status !== 'done')).toBe(true)
  expect(counts.pending).toBe(statusCounts(state, { projectId: 'p-playground' }).pending + statusCounts(state, { projectId: 'p-dashboards' }).pending + statusCounts(state, 'general').pending)
})

test('T09.01 an archived project is counted nowhere and has no card', async ({ page }) => {
  await page.goto(`${full.url}/`)
  await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Old Site/ })).toHaveCount(0)
  const names = await page.locator('main .cc-proj__name').allTextContents()
  expect(names).toEqual(['Acme Portal', 'Dashboards', 'Playground'])
  await expect(page.getByRole('main').getByRole('link', { name: /^Acme Portal.*No tasks yet/ })).toBeVisible()
})

test('T09.01 the header has Add task and no Run task with Claude', async ({ page }) => {
  await page.goto(`${full.url}/`)
  const main = page.getByRole('main')
  await expect(main.getByRole('button', { name: 'Add task' })).toBeVisible()
  await expect(page.getByRole('button', { name: /run task with claude/i })).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Good (morning|afternoon|evening), Juan$/)
  await expect(page.locator('.cc-head__eyebrow .mono-sm')).toHaveText(/^\d\d:\d\d$/)
})

test('T09.01 the empty store shows 00 tiles, no projects and nothing made up', async ({ page }) => {
  await page.goto(`${empty.url}/`)
  await expect(page.getByText('Nothing needs you right now')).toBeVisible()
  await expect(page.locator('.cc-stat__value')).toHaveText(['00', '00', '00', '00', '00'])
  await expect(page.locator('.cc-head__meta .cc-live')).toHaveCount(0)
  const empties = page.getByRole('heading', { name: 'No projects yet' })
  await expect(empties).toBeVisible()
  await expect(page.locator('.cc-proj')).toHaveCount(0)
  // New project opens the one dialog the app has.
  await page.getByRole('main').getByRole('button', { name: 'New project' }).click()
  await expect(page.getByRole('dialog', { name: 'New project' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('T09.01 skeletons, not zeros, while the first data is on its way', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/state', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`${full.url}/`)
  await expect(page.locator('.cc-stat[aria-busy="true"]')).toHaveCount(5)
  await expect(page.locator('.cc-stat__value')).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('heading', { name: 'Projects' })).toBeVisible()
  release()
  await expect(page.locator('.cc-stat__value')).toHaveCount(5)
})

test('T09.01 the Done tile is named "Done in the last 7 days, N"', async ({ page }) => {
  await page.goto(`${full.url}/`)
  const done = statusCounts(await full.state(), 'all').done
  await expect(page.getByText(`Done in the last 7 days, ${done}`)).toBeAttached()
})

test('T09.01 keyboard: Add task, the command trigger, the panels (T09.02, T09.05), then the project cards in order', async ({ page }) => {
  await page.goto(`${full.url}/`)
  await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Claude is working on' }).getByRole('link')).toHaveCount(1, { timeout: 30_000 })
  // The first-run hooks notice (T12.05) sits above the header, so its two controls come first.
  await expect(page.getByRole('link', { name: 'Open Settings' })).toBeVisible()
  await page.getByRole('main').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Open Settings' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').getByRole('button', { name: 'Add task' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /Tell Claude what to do/ })).toBeFocused()
  // Waiting for you: each title, Show all on the long question, then Respond; then the working row (T09.02).
  for (const name of ['Pick a date library', 'Show all', 'Respond to Pick a date library', 'Choose a retry policy', 'Respond to Choose a retry policy']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('region', { name: 'Waiting for you' }).getByRole('button', { name, exact: true })).toBeFocused()
  }
  // Rest of today (T09.05): Refresh calendar, then each meeting's Join (the fixture's Planning has none).
  await page.keyboard.press('Tab')
  await expect(page.getByRole('region', { name: 'Rest of today' }).getByRole('button', { name: 'Refresh calendar' })).toBeFocused()
  for (const name of ['Join Design review', 'Join Client check-in']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('region', { name: 'Rest of today' }).getByRole('link', { name })).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(page.getByRole('region', { name: 'Claude is working on' }).getByRole('link')).toBeFocused()
  for (const name of ['Acme Portal', 'Dashboards', 'Playground']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('main').getByRole('link', { name: new RegExp(`^${name}`) })).toBeFocused()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T09.01 a11y / with data in ${colorScheme} has no axe violations`, async ({ page }) => {
    await readyForAxe(page, colorScheme, () => page.goto(`${full.url}/`))
    await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible()
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}
