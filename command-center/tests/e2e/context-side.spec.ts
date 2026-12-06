import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { makeSandbox, removeSandbox } from '../fixtures/sandbox.ts'

// The `default` fixture store (R-Q-3): Playground (p-playground) has t-working In progress, Dashboards (p-dashboards) has nothing running.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let elsewhere = ''

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  elsewhere = makeSandbox('T05.06')
})

test.afterAll(async () => {
  await run.stop()
  removeSandbox(elsewhere)
})

const project = async (id: string) => (await run.state()).projects.find((p) => p.id === id)!
const toasts = (page: Page) => page.locator('.cc-toast-region')
const name = (page: Page) => page.getByRole('textbox', { name: 'Name', exact: true })

test('T05.06 empty name reverts and nothing is saved (AC 1)', async ({ page }) => {
  const before = await project('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await expect(name(page)).toHaveValue('Playground')
  await name(page).fill('')
  await name(page).press('Tab')
  await expect(name(page)).toHaveValue('Playground')
  await expect(toasts(page)).toBeEmpty()
  expect(await project('p-playground')).toEqual(before)
})

test('T05.06 a new name and a colour save when Juan leaves the field or picks, and the sidebar follows without a toast', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await name(page).fill('Dashboards 2')
  await name(page).press('Tab')
  const sidebar = page.getByRole('navigation', { name: 'Main' })
  await expect(sidebar.getByRole('link', { name: /^Dashboards 2/ })).toBeVisible()
  await expect(page.getByRole('radio', { name: /green/i })).toBeVisible()
  await page.getByRole('radio', { name: /green/i }).click()
  await expect(page.getByRole('radio', { name: /green/i })).toBeChecked()
  await expect(toasts(page)).toBeEmpty()
  await expect.poll(async () => (await project('p-dashboards')).color).toBe('green')
  expect((await project('p-dashboards')).name).toBe('Dashboards 2')
  // Put it back for the other tests.
  await name(page).fill('Dashboards')
  await name(page).press('Tab')
  await page.getByRole('radio', { name: /violet/i }).click()
  await expect.poll(async () => (await project('p-dashboards')).name).toBe('Dashboards')
  await expect.poll(async () => (await project('p-dashboards')).color).toBe('violet')
})

test('T05.06 Copy path puts the path on the clipboard and "Copied path" shows for 5 s (AC 2)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { folder } = await project('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Copy path' }).click()
  await expect(toasts(page)).toContainText('Copied path')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(folder)
  await expect(toasts(page)).toBeEmpty({ timeout: 8_000 })
})

test('T05.06 Open folder writes the canonical folder to the opener log (AC 3)', async ({ page }) => {
  const { folder } = await project('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Open folder' }).click()
  await expect.poll(() => readFileSync(run.openerLog(), 'utf8')).toContain(JSON.stringify(folder).slice(1, -1))
  const lines = readFileSync(run.openerLog(), 'utf8').trim().split(String.fromCharCode(10)).map((l) => JSON.parse(l))
  expect(lines.at(-1).target).toBe(folder)
})

test('T05.06 Change folder is refused with the reason while a task is In progress (AC 4)', async ({ page }) => {
  const before = await project('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Change folder' }).click()
  await page.getByRole('textbox', { name: /New folder/ }).fill(elsewhere)
  await page.getByRole('button', { name: 'Use this folder' }).click()
  await expect(page.getByRole('alert').filter({ hasText: "The folder can't change while a task is In progress or Waiting" })).toBeVisible()
  expect((await project('p-playground')).folder).toBe(before.folder)
  await expect(page.getByTestId('project-folder')).toHaveText(before.folder)
})

test('T05.06 Change folder moves a project with nothing running to a free folder, and refuses one another project uses', async ({ page }) => {
  test.setTimeout(120_000)
  // Its own server: a folder under the temp folder can be left but not chosen again (Pick a project folder), so this test cannot put it back.
  const own = await startFixtureServer('default')
  try {
    const { folder: playground } = ((await own.state()).projects.find((p) => p.id === 'p-playground'))!
    await page.goto(`${own.url}/projects/p-dashboards/context`)
    await page.getByRole('button', { name: 'Change folder' }).click()
    const field = page.getByRole('textbox', { name: /New folder/ })
    await field.fill(playground)
    await page.getByRole('button', { name: 'Use this folder' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Playground already uses this folder.' })).toBeVisible()
    await field.fill(elsewhere)
    await field.press('Enter')
    await expect(page.getByTestId('project-folder')).toHaveText(elsewhere)
    expect(((await own.state()).projects.find((p) => p.id === 'p-dashboards'))!.folder).toBe(elsewhere)
    await expect(page.getByRole('button', { name: 'Change folder' })).toBeFocused()
  } finally {
    await own.stop()
  }
})

test('T05.06 Allow commands is saved with the warning; other projects keep the default (AC 5)', async ({ page }) => {
  const warning = 'Claude can run commands in this folder without asking.'
  await page.goto(`${run.url}/projects/p-playground/context`)
  await expect(page.getByRole('radio', { name: 'Use the default (Accept edits)' })).toBeChecked()
  await expect(page.getByText(warning)).toHaveCount(0)
  await page.getByRole('radio', { name: 'Allow commands (auto)' }).click()
  await expect(page.getByText(warning)).toBeVisible()
  await expect.poll(async () => (await project('p-playground')).allowCommands).toBe(true)
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Allow commands (auto)' })).toBeChecked()
  await expect(page.getByText(warning)).toBeVisible()
  expect((await project('p-dashboards')).allowCommands).toBeUndefined()
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await expect(page.getByRole('radio', { name: 'Use the default (Accept edits)' })).toBeChecked()
  // Put it back for the other tests.
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('radio', { name: 'Use the default (Accept edits)' }).click()
  await expect.poll(async () => (await project('p-playground')).allowCommands).toBe(false)
})

test('T05.06 the keyboard path runs through the side cards, with one Tab stop for the colours and for Background runs', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await page.getByRole('button', { name: 'Open folder' }).focus()
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement).getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '')
  const seen: string[] = []
  for (let i = 0; i < 8; i++) {
    seen.push(await focused())
    await page.keyboard.press('Tab')
  }
  expect(seen.slice(0, 3)).toEqual(['Open folder', 'Copy path', 'Change folder'])
  expect(seen).toContain('Archive project')
  // One stop in the swatches and one in Background runs: after Name, two Tabs reach the colour then the mode, then Archive project.
  await name(page).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: /violet/i })).toBeFocused()
  // The arrows move and pick; the next colour is saved, and the way back puts Dashboards' colour right again.
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: /violet/i })).not.toBeChecked()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('radio', { name: /violet/i })).toBeChecked()
  await expect(page.getByRole('radio', { name: /violet/i })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: 'Use the default (Accept edits)' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('region', { name: 'Archive or delete' }).getByRole('button', { name: 'Archive project' })).toBeFocused()
})

test('T05.06 a refused colour or Background runs save shows its error under that control, not under Name (AC 7)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await expect(name(page)).toHaveValue('Dashboards')
  await page.route('**/api/commands', (route) => route.fulfill({ status: 422, json: { error: 'SERVER SAYS NO' } }))
  const nameField = page.locator('.cc-field').filter({ has: name(page) })
  // Each error is the control's next sibling, so it is under that control.
  const swatchError = page.locator('.cc-swatches + [role=alert]')
  const background = page.locator('[role=radiogroup][aria-label="Background runs"]').locator('xpath=../following-sibling::*[1]')

  await page.getByRole('radio', { name: /teal/i }).click()
  await expect(swatchError).toHaveText('SERVER SAYS NO')
  await expect(page.getByRole('radio', { name: /violet/i })).toBeChecked()
  await expect(nameField.getByRole('alert')).toHaveCount(0)

  await page.getByRole('radio', { name: 'Allow commands (auto)' }).click()
  await expect(background).toHaveText('SERVER SAYS NO')
  await expect(page.getByRole('radio', { name: 'Use the default (Accept edits)' })).toBeChecked()
  await expect(nameField.getByRole('alert')).toHaveCount(0)
  expect((await project('p-dashboards')).color).toBe('violet')
})
