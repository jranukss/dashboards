import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` fixture store (R-Q-3): Playground, Dashboards and an archived project; three general tasks.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = run.url
})

test.afterAll(async () => {
  await run.stop()
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const titles = (where: Locator) => where.locator('.cc-task__titletext').allTextContents()

async function openFrom(page: Page, path: string, button = 'Add task') {
  await page.goto(`${url}${path}`)
  await page.getByRole('main').getByRole('button', { name: button, exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  await expect(dialog).toBeVisible()
  return { dialog, title: dialog.getByRole('textbox', { name: 'Title' }), project: dialog.getByLabel('Project'), add: dialog.getByRole('button', { name: 'Add task', exact: true }) }
}

test('T06.01 added at the bottom of Pending (AC 1)', async ({ page }) => {
  const { dialog, title, project, add } = await openFrom(page, '/projects/p-playground')
  await expect(title).toBeFocused()
  await expect(project).toHaveValue('p-playground')
  await title.fill('QA task')
  await dialog.getByLabel('Due', { exact: true }).fill('2026-12-24')
  await dialog.getByRole('radio', { name: 'High' }).click()
  await add.click()
  await expect(dialog).toBeHidden()
  const pending = lane(page, /^Pending/)
  await expect.poll(async () => (await titles(pending)).at(-1)).toBe('QA task')
  // Already on that board: no View.
  const toast = page.locator('.cc-toast-region')
  await expect(toast).toContainText('Task added to Playground · Pending')
  await expect(toast.getByRole('button', { name: 'View' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add task' }).first()).toBeFocused()
  const saved = (await run.state()).tasks.find((t) => t.title === 'QA task')!
  expect(saved).toMatchObject({ projectId: 'p-playground', due: '2026-12-24', priority: 'high', status: 'pending' })
})

test('T06.01 an empty title shows the error under Title with focus there, and creates nothing (AC 2)', async ({ page }) => {
  const before = (await run.state()).tasks.length
  const commands: string[] = []
  page.on('request', (r) => r.url().endsWith('/api/commands') && commands.push(r.url()))
  const { dialog, title, add } = await openFrom(page, '/projects/p-playground')
  await add.click()
  await expect(dialog.getByRole('alert')).toHaveText('Give the task a title.')
  await expect(title).toBeFocused()
  await title.press('Enter')
  await expect(title).toBeFocused()
  expect(commands).toEqual([])
  expect((await run.state()).tasks).toHaveLength(before)
})

test('T06.01 Project starts at the board or at No project on General tasks (AC 3)', async ({ page }) => {
  const board = await openFrom(page, '/projects/p-playground')
  await expect(board.project).toHaveValue('p-playground')
  await page.keyboard.press('Escape')
  const lanePending = lane(page, /^Pending/)
  await lanePending.getByRole('button', { name: 'Add task to Playground' }).click()
  await expect(page.getByRole('dialog', { name: 'Add task' }).getByLabel('Project')).toHaveValue('p-playground')
  await page.keyboard.press('Escape')

  const general = await openFrom(page, '/general')
  await expect(general.project).toHaveValue('')
})

test('T06.01 Escape after typing closes the dialog and creates nothing (AC 4)', async ({ page }) => {
  const before = (await run.state()).tasks.length
  const { dialog, title } = await openFrom(page, '/projects/p-playground')
  await title.fill('Never saved')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Never saved')).toHaveCount(0)
  expect((await run.state()).tasks).toHaveLength(before)
})

test('T06.01 No project goes to General tasks only, with a View toast (AC 5)', async ({ page }) => {
  const { dialog, title, project } = await openFrom(page, '/')
  await project.selectOption({ label: 'No project (general)' })
  await title.fill('Call Kevin')
  await title.press('Enter')
  await expect(dialog).toBeHidden()
  const toast = page.locator('.cc-toast-region')
  await expect(toast).toContainText('General task added')
  await toast.getByRole('button', { name: 'View' }).click()
  await expect(page).toHaveURL(/\/general$/)
  expect((await run.state()).tasks.find((t) => t.title === 'Call Kevin')!.projectId).toBeUndefined()

  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toBeVisible()
  await expect(page.locator('.cc-task', { hasText: 'Call Kevin' })).toHaveCount(0)
})

test('T06.01 Add task from Home offers the last project used, and not one that was archived (AC 7)', async ({ page }) => {
  const first = await openFrom(page, '/')
  await first.project.selectOption('p-dashboards')
  await first.title.fill('On Dashboards')
  await first.add.click()
  await expect(first.dialog).toBeHidden()

  const again = await openFrom(page, '/')
  await expect(again.project).toHaveValue('p-dashboards')
  await page.keyboard.press('Escape')

  const archive = await page.request.post(`${url}/api/commands`, {
    headers: { origin: url },
    data: { type: 'project.archive', payload: { id: 'p-dashboards' }, expect: { rev: (await run.state()).projects.find((p) => p.id === 'p-dashboards')!.rev } },
  })
  expect(archive.ok()).toBe(true)
  const after = await openFrom(page, '/')
  await expect(after.project).toHaveValue('')
  await expect(after.dialog.getByRole('alert')).toHaveCount(0)
})

test('T06.01 with 13 active projects Project is a Combobox that filters (AC 6)', async ({ page }) => {
  test.setTimeout(120_000)
  const big = await startFixtureServer('big')
  try {
    await page.goto(`${big.url}/`)
    await page.getByRole('main').getByRole('button', { name: 'Add task', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Add task' })
    const combo = dialog.getByRole('combobox', { name: 'Project' })
    await expect(combo).toBeVisible()
    await combo.fill('Project 07')
    await expect(dialog.getByRole('option')).toHaveText(['Big Project 07'])
    await combo.fill('zzzz')
    await expect(dialog.getByRole('option')).toHaveText(['No project matches'])
  } finally {
    await big.stop()
  }
})
