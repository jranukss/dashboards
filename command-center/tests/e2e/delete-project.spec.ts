import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// Delete a project with Undo (T05.08) on the `default` fixture store: Playground (p-playground) has 12 tasks and a folder in the sandbox.
// Every test starts its own server, because deleting writes to the store.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop().catch(() => {})
})

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const toasts = (page: Page) => page.locator('.cc-toast-region')
const playground = async () => {
  const store = await run.state()
  return { project: store.projects.find((p) => p.id === 'p-playground'), tasks: store.tasks.filter((t) => t.projectId === 'p-playground'), store }
}
/** Every file under the folder with its size, mtime and text, for "unchanged on disk". */
const snapshot = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .map((e) => {
      const file = path.join(e.parentPath, e.name)
      return `${file}|${e.isFile() ? `${statSync(file).size}|${statSync(file).mtimeMs}|${readFileSync(file, 'utf8')}` : 'dir'}`
    })
    .sort()

async function openDeleteDialog(page: Page, id = 'p-playground') {
  await page.goto(`${run.url}/projects/${id}/context`)
  await expect(page.getByRole('heading', { name: 'Archive or delete' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete project' }).click()
  return page.getByRole('alertdialog')
}

test('T05.08 dialog names the task count', async ({ page }) => {
  const { tasks } = await playground()
  expect(tasks).toHaveLength(12)
  const dialog = await openDeleteDialog(page)
  await expect(dialog).toHaveAccessibleName('Delete Playground?')
  await expect(dialog).toHaveAccessibleDescription(/^Playground and its 12 tasks are removed from Command Center\. The folder and its files stay on disk\./)
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  expect((await playground()).tasks).toHaveLength(12)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect((await playground()).project).toBeDefined()
  await expect(page.getByRole('button', { name: 'Delete project' })).toBeFocused()
})

test('T05.08 Cancel changes nothing', async ({ page }) => {
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect((await playground()).tasks).toHaveLength(12)
  await expect(toasts(page).getByRole('button', { name: 'Undo' })).toHaveCount(0)
})

test('T05.08 Undo minutes later restores the project, its tasks, columns and order', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 9, 17, 12, 0) })
  const before = await playground()
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Delete project' }).click()

  await expect(page).toHaveURL(`${run.url}/`)
  await expect(toasts(page)).toContainText('Deleted Playground')
  await expect(toasts(page).getByRole('button', { name: 'Undo' })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: /^Playground/ })).toHaveCount(0)
  const gone = await playground()
  expect(gone.project).toBeUndefined()
  expect(gone.tasks).toEqual([])

  await page.clock.fastForward('05:00')
  await expect(toasts(page).getByRole('button', { name: 'Undo' })).toBeVisible()
  await toasts(page).getByRole('button', { name: 'Undo' }).click()

  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)
  await expect(sidebar(page).getByRole('link', { name: /^Playground/ })).toBeVisible()
  const after = await playground()
  const shape = (tasks: typeof before.tasks) => tasks.map((t) => [t.id, t.status, t.order]).sort()
  expect(shape(after.tasks)).toEqual(shape(before.tasks))
  expect(after.project).toMatchObject({ id: 'p-playground', name: before.project!.name, folder: before.project!.folder })
  expect(after.store.deletedFolders).toEqual(before.store.deletedFolders)
})

test('T05.08 Ctrl+Z undoes the delete while the toast shows', async ({ page }) => {
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  await page.keyboard.press('Control+z')
  await expect(page).toHaveURL(`${run.url}/projects/p-playground`)
  expect((await playground()).tasks).toHaveLength(12)
})

test('T05.08 closing the toast makes it final; the tasks appear nowhere', async ({ page }) => {
  const before = await playground()
  const folder = before.project!.folder
  const files = snapshot(folder)
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  await toasts(page).getByRole('button', { name: 'Close' }).click()
  await expect(toasts(page).getByRole('button', { name: 'Undo' })).toHaveCount(0)

  await expect.poll(async () => (await run.state()).deletedFolders.some((f) => f.toLowerCase() === folder.toLowerCase())).toBe(true)
  const after = await playground()
  expect(after.store.pendingDeletes).toEqual([])
  expect(after.store.tasks.some((t) => t.projectId === 'p-playground')).toBe(false)
  for (const route of ['/', '/general', '/due']) {
    await page.goto(`${run.url}${route}`)
    await expect(page.getByRole('main')).toBeVisible()
    for (const task of before.tasks) await expect(page.getByText(task.title, { exact: true })).toHaveCount(0)
  }
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toHaveCount(0)
  await page.keyboard.press('Control+z')
  expect((await playground()).project).toBeUndefined()
  expect(snapshot(folder)).toEqual(files)
})

test('T05.08 another toast replacing the Undo toast makes the delete final', async ({ page }) => {
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  await page.getByRole('button', { name: 'Add task' }).first().click()
  await page.getByRole('textbox', { name: 'Title' }).fill('Replace the toast')
  await page.getByRole('button', { name: 'Add task' }).last().click()
  await expect(toasts(page)).not.toContainText('Deleted Playground')
  await expect.poll(async () => (await run.state()).pendingDeletes).toEqual([])
  expect((await playground()).project).toBeUndefined()
})

test('T05.08 the folder and its files are unchanged after a delete', async ({ page }) => {
  const folder = (await playground()).project!.folder
  const files = snapshot(folder)
  expect(files.length).toBeGreaterThan(0)
  const dialog = await openDeleteDialog(page)
  await dialog.getByRole('button', { name: 'Delete project' }).click()
  await expect(toasts(page)).toContainText('Deleted Playground')
  expect(snapshot(folder)).toEqual(files)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T05.08 screenshot of the Delete dialog in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    const dialog = await openDeleteDialog(page)
    await expect(dialog).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/shots/T05.08-delete-dialog-${colorScheme}.png` })
    await page.goto(`${run.url}/projects/p-playground/context`)
    await page.screenshot({ path: `test-results/shots/T05.08-context-${colorScheme}.png`, fullPage: true })
  })
}

test('T05.08 Delete project waits while the CLAUDE.md editor has unsaved edits', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  const editor = page.getByRole('textbox', { name: 'CLAUDE.md' })
  await editor.fill('# Edited, not saved')
  const button = page.getByRole('button', { name: 'Delete project' })
  await expect(button).toBeDisabled()
  await expect(button).toHaveAttribute('title', 'Save or discard your changes on this page first.')
  await button.click({ force: true })
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(editor).toHaveValue('# Edited, not saved')
  expect((await run.state()).projects.some((p) => p.id === 'p-dashboards')).toBe(true)
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(button).toBeEnabled()
})

test('T05.08 Delete project waits while a new CLAUDE.md has not been saved', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await expect(page.getByRole('textbox', { name: 'CLAUDE.md' })).toBeVisible()
  const button = page.getByRole('button', { name: 'Delete project' })
  await expect(button).toBeDisabled()
  await expect(button).toHaveAttribute('title', 'Save or discard your changes on this page first.')
  await button.click({ force: true })
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect((await playground()).project).toBeDefined()
})

test('T05.08 Delete project waits while the Change folder form is open', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await page.getByRole('button', { name: 'Change folder' }).click()
  await expect(page.getByRole('textbox', { name: 'New folder' })).toBeVisible()
  const button = page.getByRole('button', { name: 'Delete project' })
  await expect(button).toBeDisabled()
  await expect(button).toHaveAttribute('title', 'Save or discard your changes on this page first.')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(button).toBeEnabled()
  expect((await run.state()).projects.some((p) => p.id === 'p-dashboards')).toBe(true)
})
