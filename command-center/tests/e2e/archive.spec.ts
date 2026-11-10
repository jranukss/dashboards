import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// Archive and unarchive (T05.07) on the `default` fixture store: Dashboards (p-dashboards) is active with one task due soon and no running
// session, Acme Portal (p-acme) has no tasks, Old Site (p-oldsite) is archived with one stopped background run. Every test starts its own
// server, because archiving writes to the store.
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
const closedAt = async (id: string) => (await run.state()).projects.find((p) => p.id === id)!.closedAt
const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })

async function openArchiveDialog(page: Page, id: string) {
  await page.goto(`${run.url}/projects/${id}`)
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeEnabled()
  await page.getByRole('button', { name: 'Archive project' }).click()
  return page.getByRole('dialog')
}

test('T05.07 archive hides everywhere, Undo returns', async ({ page }) => {
  const dialog = await openArchiveDialog(page, 'p-dashboards')
  await expect(dialog).toHaveAccessibleName('Archive Dashboards?')
  await expect(dialog.getByRole('listitem').filter({ hasText: /due in the next 7 days/ })).toHaveCount(1)
  await expect(dialog).not.toContainText(/paused/i)
  await dialog.getByRole('button', { name: 'Archive project' }).click()

  await expect(page).toHaveURL(`${run.url}/`)
  await expect(toasts(page)).toContainText('Archived Dashboards')
  await expect(toasts(page).getByRole('button', { name: 'Undo' })).toBeVisible()
  expect(await closedAt('p-dashboards')).toBeGreaterThan(0)
  await expect(sidebar(page).getByRole('link', { name: /^Dashboards/ })).toHaveCount(0)
  await sidebar(page).getByRole('button', { name: /Archived projects/ }).click()
  await expect(sidebar(page).getByRole('link', { name: 'Dashboards' })).toBeVisible()
  await expect(page.getByRole('main').getByText('Dashboards', { exact: true })).toHaveCount(0)
})

test('T05.07 Undo and Ctrl+Z bring the project back and open its board', async ({ page }) => {
  const dialog = await openArchiveDialog(page, 'p-dashboards')
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await expect(toasts(page)).toContainText('Archived Dashboards')
  await page.keyboard.press('Control+z')
  await expect(page).toHaveURL(`${run.url}/projects/p-dashboards`)
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboards' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add task' }).first()).toBeVisible()
  expect(await closedAt('p-dashboards')).toBeUndefined()
  await expect(sidebar(page).getByRole('link', { name: /^Dashboards/ })).toBeVisible()
})

test('T05.07 Undo from the toast button restores the project', async ({ page }) => {
  const dialog = await openArchiveDialog(page, 'p-dashboards')
  await dialog.getByRole('button', { name: 'Archive project' }).click()
  await toasts(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(`${run.url}/projects/p-dashboards`)
  expect(await closedAt('p-dashboards')).toBeUndefined()
})

test('T05.07 Cancel and Escape in the dialog change nothing', async ({ page }) => {
  const before = await run.state()
  const dialog = await openArchiveDialog(page, 'p-dashboards')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeFocused()
  await page.getByRole('button', { name: 'Archive project' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(`${run.url}/projects/p-dashboards`)
  await expect(toasts(page)).toBeEmpty()
  expect((await run.state()).projects).toEqual(before.projects)
})

test('T05.07 the Context tab archives with the same dialog', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await page.getByRole('region', { name: 'Archive or delete' }).getByRole('button', { name: 'Archive project' }).click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Archive Dashboards?')
  await page.getByRole('dialog').getByRole('button', { name: 'Archive project' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  expect(await closedAt('p-dashboards')).toBeGreaterThan(0)
})

test('T05.07 archived header has no actions; Unarchive is in the banner', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite`)
  await expect(page.getByRole('heading', { level: 1, name: 'Old Site' })).toBeVisible()
  const header = page.locator('header.cc-head')
  await expect(header.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add task' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Archive project', exact: true })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(/Home\s*Archived projects/)
  const banner = page.getByRole('status').filter({ hasText: 'Archived' })
  await expect(banner).toContainText('Archived Oct 10.')
  await expect(banner).toContainText('1 background run was stopped; its conversation is kept.')
  await expect(banner).not.toContainText(/paused/i)
  await expect(banner.getByRole('button', { name: 'Unarchive project' })).toBeVisible()
  await expect(page.getByText('Read-only while the project is archived')).toBeVisible()
})

test('T05.07 an archived project with no sessions has no session sentence (AC 5)', async ({ page }) => {
  const acme = (await run.state()).projects.find((p) => p.id === 'p-acme')!
  const reply = await page.request.post(`${run.url}/api/commands`, {
    headers: { Origin: run.url },
    data: { type: 'project.archive', payload: { id: 'p-acme' }, expect: { rev: acme.rev } },
  })
  expect(reply.ok()).toBe(true)
  await page.goto(`${run.url}/projects/p-acme`)
  const banner = page.getByRole('status').filter({ hasText: 'Archived' })
  await expect(banner).toHaveText(/^Archived [A-Z][a-z]{2} \d{1,2}\. Hidden from the sidebar, Home and Due dates\. Nothing was deleted\. Unarchive project$/)
  await expect(banner).not.toContainText(/paused|stopped|keeps running/)
})

test('T05.07 Unarchive restores the project and opens the live board', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite`)
  await page.getByRole('button', { name: 'Unarchive project' }).click()
  await expect(toasts(page)).toContainText('Unarchived Old Site')
  await expect(page).toHaveURL(`${run.url}/projects/p-oldsite`)
  expect(await closedAt('p-oldsite')).toBeUndefined()
  await expect(sidebar(page).getByRole('link', { name: /^Old Site/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add task' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeEnabled()
  await expect(page.locator('.cc-task__grip').first()).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Archived Oct' })).toHaveCount(0)
})

test('T05.07 @drag the archived board has no grips and nothing can be dragged by mouse, touch or keyboard', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite`)
  const pending = lane(page, /^Pending/)
  const card = pending.locator('.cc-task').first()
  await expect(card).toBeVisible()
  await expect(page.locator('.cc-task__grip')).toHaveCount(0)
  await expect(page.locator('.cc-task__action')).toHaveCount(0)
  await expect(pending.getByRole('button', { name: /Add task/ })).toHaveCount(0)
  const before = await run.state()

  const box = (await card.boundingBox())!
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const target = (await lane(page, /^In review/).boundingBox())!
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
  await page.mouse.move(target.x + target.width / 2, target.y + 80, { steps: 20 })
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.mouse.up()

  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', from.x, from.y)
  for (let i = 1; i <= 10; i++) await touch('touchMove', from.x + ((target.x + target.width / 2 - from.x) * i) / 10, from.y + ((target.y + 80 - from.y) * i) / 10)
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await touch('touchEnd', 0, 0)

  await card.getByRole('button').first().focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await expect(page.locator('[aria-live]', { hasText: /Picked up|Moved to/ })).toHaveCount(0)

  expect((await run.state()).tasks).toEqual(before.tasks)
})

test('T05.07 the archived Context tab is read-only', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite/context`)
  await expect(page.getByRole('heading', { level: 1, name: 'Old Site' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unarchive project' })).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(Save|Discard|Change folder|Create CLAUDE\.md|Archive project|Delete project)$/ })).toHaveCount(0)
  const folder = page.getByRole('region', { name: 'Folder' })
  await expect(folder.getByRole('button')).toHaveText(['Open folder', 'Copy path'])
  const project = page.getByRole('region', { name: 'Project' })
  await expect(project.getByRole('term')).toHaveText(['Name', 'Color', 'Background runs'])
  await expect(project.getByRole('definition').first()).toHaveText('Old Site')
  await expect(page.getByText("Archive and delete aren't offered here. Unarchive the project first.")).toBeVisible()
})

test('T05.07 while the project loads, Archive project is disabled and the lane has no Add task row (BUG-039)', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await route.continue().catch(() => {})
  })
  await page.goto(`${run.url}/projects/p-playground`)
  await page.waitForTimeout(700)
  await expect(page.getByRole('region', { name: 'Pending, loading' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add task' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Add task to/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Archive project' })).toBeDisabled()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T05.07 an archived project's CLAUDE.md shows as text, with no axe violations in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    const dashboards = (await run.state()).projects.find((p) => p.id === 'p-dashboards')!
    const reply = await page.request.post(`${run.url}/api/commands`, {
      headers: { Origin: run.url },
      data: { type: 'project.archive', payload: { id: 'p-dashboards' }, expect: { rev: dashboards.rev } },
    })
    expect(reply.ok()).toBe(true)
    await page.goto(`${run.url}/projects/p-dashboards/context`)
    const text = page.locator('#claude-md pre')
    await expect(text).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveCount(0)
    await expect(page.getByText('Read-only while the project is archived. Unarchive it to edit.')).toBeVisible()
    await page.screenshot({ path: `test-results/shots/T05.07-archived-claude-md-${colorScheme}.png` })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}

// Screenshots for the ticket's Evidence (light and dark).
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T05.07 screenshots of the archived board, its Context tab and the Archive dialog in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto(`${run.url}/projects/p-oldsite`)
    await expect(page.getByRole('button', { name: 'Unarchive project' })).toBeVisible()
    await expect(lane(page, /^Pending/).locator('.cc-task').first()).toBeVisible()
    await page.screenshot({ path: `test-results/shots/T05.07-archived-board-${colorScheme}.png`, fullPage: true })
    await page.goto(`${run.url}/projects/p-oldsite/context`)
    await expect(page.getByText("Archive and delete aren't offered here. Unarchive the project first.")).toBeVisible()
    await page.screenshot({ path: `test-results/shots/T05.07-archived-context-${colorScheme}.png`, fullPage: true })
    const dialog = await openArchiveDialog(page, 'p-playground')
    await expect(dialog.getByRole('listitem').first()).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/shots/T05.07-archive-dialog-${colorScheme}.png` })
  })
}

// CR05.07-01: archiving turns the page read-only, so it waits while the Context tab holds work that is not saved.
async function expectArchiveWaits(page: Page, id: string) {
  const buttons = page.getByRole('button', { name: 'Archive project', exact: true })
  await expect(buttons).toHaveCount(2)
  for (const button of await buttons.all()) {
    await expect(button).toBeDisabled()
    await expect(button).toHaveAttribute('title', 'Save or discard your changes on this page first.')
  }
  expect(await closedAt(id)).toBeUndefined()
}

test('T05.07 Archive project waits while the CLAUDE.md editor has unsaved edits, and the edit stays', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  const editor = page.getByRole('textbox', { name: 'CLAUDE.md' })
  await editor.fill('# Edited, not saved')
  await expectArchiveWaits(page, 'p-dashboards')
  await expect(editor).toHaveValue('# Edited, not saved')
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('button', { name: 'Archive project', exact: true })).toHaveCount(2)
  for (const button of await page.getByRole('button', { name: 'Archive project', exact: true }).all()) await expect(button).toBeEnabled()
})

test('T05.07 Archive project waits while a new CLAUDE.md has not been saved (T05.12 template)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await expect(page.getByRole('textbox', { name: 'CLAUDE.md' })).toBeVisible()
  await expectArchiveWaits(page, 'p-playground')
})

test('T05.07 Archive project waits while the Change folder form is open', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await page.getByRole('button', { name: 'Change folder' }).click()
  await expect(page.getByRole('textbox', { name: 'New folder' })).toBeVisible()
  await expectArchiveWaits(page, 'p-dashboards')
  await page.getByRole('button', { name: 'Cancel' }).click()
  for (const button of await page.getByRole('button', { name: 'Archive project', exact: true }).all()) await expect(button).toBeEnabled()
})

test('T13.06 Archive project is reachable by Tab and says why while the editor is dirty', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await page.getByRole('textbox', { name: 'CLAUDE.md' }).fill('# Edited, not saved')
  const button = page.getByRole('button', { name: 'Archive project', exact: true }).first()
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).not.toHaveAttribute('disabled', /.*/)
  await expect(button).toHaveAccessibleDescription('Save or discard your changes on this page first.')
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await closedAt('p-dashboards')).toBeUndefined()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T13.08 the Archive dialog has no axe violations idle or busy, and busy keeps Close focusable but inert in ${colorScheme} (AC 5, AC 9)`, async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/commands', async (route) => {
      await held
      await route.continue().catch(() => {})
    })
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/projects/p-dashboards`))
    await page.getByRole('button', { name: 'Archive project' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await dialog.getByRole('button', { name: 'Archive project' }).click()
    const close = dialog.getByRole('button', { name: 'Close' })
    await expect(close).toHaveAttribute('aria-disabled', 'true')
    await close.focus()
    await expect(close).toBeFocused()
    await expect(close).toHaveAccessibleDescription('Waiting for the background runs to stop.')
    await page.screenshot({ path: `test-results/shots/T13.08-archive-busy-${colorScheme}.png` })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await close.click({ force: true })
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await expect(dialog).toBeVisible()
    await expect(close).toBeFocused()
    release()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('#cc-main')).toBeFocused()
  })
}
