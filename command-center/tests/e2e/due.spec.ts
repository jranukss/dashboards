import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The `default` store: Renew the staging certificate (Playground, due yesterday), Send the weekly summary (Dashboards, today),
// Write onboarding checklist (Playground, tomorrow), the archived Old Site, and two general tasks without a date.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const group = (page: Page, name: string) => page.getByRole('region', { name: new RegExp(`^${name}`) })
const sidebarDue = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Due dates 2 due today or overdue' })

/** Gives a task a due date through the API, as another tab would. */
async function setDue(page: Page, id: string, due: string) {
  const task = (await run.state()).tasks.find((t) => t.id === id)!
  const reply = await page.request.post(`${run.url}/api/commands`, {
    headers: { Origin: run.url },
    data: { type: 'task.patch', payload: { id, set: { due } }, expect: { due: task.due ?? null } },
  })
  expect(reply.ok(), await reply.text()).toBe(true)
}

/** The local date `days` from today (YYYY-MM-DD). */
const inDays = (days: number) => {
  const now = new Date()
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
}

test('T06.07 overdue in red with 1 d late, and the sidebar count includes it (AC 1)', async ({ page }) => {
  await page.goto(`${run.url}/due`)
  const overdue = group(page, 'Overdue')
  const row = overdue.getByRole('button', { name: /Renew the staging certificate/ })
  await expect(row.locator('.cc-due__rel--late')).toHaveText('1 d late')
  await expect(overdue.getByRole('heading', { level: 2 })).toHaveText('Overdue 1')
  await expect(group(page, 'Today').getByRole('button', { name: /Send the weekly summary/ })).toContainText('today')
  await expect(group(page, 'Tomorrow').getByRole('button', { name: /Write onboarding checklist/ })).toContainText('tomorrow')
  await expect(group(page, 'Next 7 days').getByText('Nothing else due in the next 7 days.')).toBeVisible()
  await expect(group(page, 'Later').getByText('Nothing later.')).toBeVisible()
  await expect(sidebarDue(page)).toBeVisible()
})

test("T06.07 Done tasks and an archived project's tasks are in no group and no count (AC 2)", async ({ page }) => {
  await setDue(page, 't-done-today', inDays(0))
  const dashboards = (await run.state()).projects.find((p) => p.id === 'p-dashboards')!
  const archive = await page.request.post(`${run.url}/api/commands`, {
    headers: { Origin: run.url },
    data: { type: 'project.archive', payload: { id: 'p-dashboards' }, expect: { rev: dashboards.rev } },
  })
  expect(archive.ok()).toBe(true)
  await page.goto(`${run.url}/due`)
  await expect(group(page, 'Overdue').getByRole('button')).toHaveCount(1)
  await expect(group(page, 'Today').getByText('Nothing due today.')).toBeVisible()
  await expect(page.getByText('Draft the release notes')).toHaveCount(0)
  await expect(page.getByText('Send the weekly summary')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Due dates 1 due today or overdue' })).toBeVisible()
})

test('T06.07 the General tasks filter shows only tasks without a project, and the counts follow (AC 3)', async ({ page }) => {
  await setDue(page, 't-kevin', inDays(2))
  await page.goto(`${run.url}/due`)
  await expect(group(page, 'Overdue').getByRole('button')).toHaveCount(1)
  await page.getByLabel('Show').selectOption({ label: 'General tasks' })
  await expect(group(page, 'Next 7 days').getByRole('button', { name: /Give Kevin feedback/ })).toContainText('General task')
  await expect(group(page, 'Next 7 days').getByRole('heading', { level: 2 })).toHaveText('Next 7 days 1')
  await expect(group(page, 'Overdue').getByText('Nothing overdue.')).toBeVisible()
  await expect(page.getByText('Renew the staging certificate')).toHaveCount(0)
  await page.getByLabel('Show').selectOption({ label: 'Dashboards' })
  await expect(group(page, 'Today').getByRole('button')).toHaveCount(1)
  await expect(group(page, 'Overdue').getByText('Nothing overdue.')).toBeVisible()
})

test('T06.07 a filter with no dated tasks says so, and No due date still lists them', async ({ page }) => {
  await page.goto(`${run.url}/due`)
  await page.getByLabel('Show').selectOption({ label: 'General tasks' })
  await expect(page.getByText('No open tasks with a due date in General tasks.')).toBeVisible()
  const none = page.getByRole('button', { name: /^No due date/ })
  await expect(none).toHaveAttribute('aria-expanded', 'false')
  await none.click()
  await expect(page.getByRole('button', { name: /^No date .*Give Kevin feedback/ })).toBeVisible()
})

test('T06.07 two tasks due the same day list the High priority one first (AC 4)', async ({ page }) => {
  await setDue(page, 't-dash-due-today', inDays(1))
  await page.goto(`${run.url}/due`)
  const rows = group(page, 'Tomorrow').getByRole('button')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Write onboarding checklist')
  await expect(rows.last()).toContainText('Send the weekly summary')
})

test('T06.07 clearing a due date in the drawer moves the row to No due date without a reload (AC 5)', async ({ page }) => {
  await page.goto(`${run.url}/due`)
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await group(page, 'Tomorrow').getByRole('button', { name: /Write onboarding checklist/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Write onboarding checklist' })
  await expect(drawer).toBeVisible()
  await drawer.getByRole('button', { name: /^Clear/ }).click()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(group(page, 'Tomorrow').getByText('Nothing due tomorrow.')).toBeVisible()
  await page.getByRole('button', { name: /^No due date/ }).click()
  await expect(page.getByRole('button', { name: /^No date .*Write onboarding checklist/ })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
})

test('T06.07 keyboard: Show, Add task, rows (Enter opens the drawer), then the No due date disclosure', async ({ page }) => {
  await page.goto(`${run.url}/due`)
  await page.getByLabel('Show').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Add task' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /Renew the staging certificate/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Renew the staging certificate' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: /Write onboarding checklist/ }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /^No due date/ })).toBeFocused()
})

test('T06.07 a due date set in another tab moves its row live', async ({ page }) => {
  await page.goto(`${run.url}/due`)
  await expect(group(page, 'Next 7 days').getByText('Nothing else due in the next 7 days.')).toBeVisible()
  await setDue(page, 't-login-copy', inDays(7))
  await expect(group(page, 'Next 7 days').getByRole('button', { name: /Fix login copy/ })).toContainText('in 7 d')
})

test('T13.08 an open No due date with nothing in it shows the empty line, and has no axe violations in light and dark (AC 7, AC 9)', async ({ page }) => {
  await setDue(page, 't-dash-review', inDays(3))
  for (const colorScheme of ['light', 'dark'] as const) {
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/due`))
    await page.getByLabel('Show').selectOption({ label: 'Dashboards' })
    const none = page.getByRole('button', { name: /^No due date/ })
    await none.click()
    await expect(page.getByText('No open tasks without a due date.')).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T13.08-due-empty-${colorScheme}.png` })
  }
  await page.getByLabel('Show').selectOption({ label: 'General tasks' })
  await expect(page.getByText('No open tasks without a due date.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^No date .*Give Kevin feedback/ })).toBeVisible()
})
