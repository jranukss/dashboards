import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { makeSandbox, removeSandbox } from '../fixtures/sandbox.ts'

// The `default` fixture store (R-Q-3): Playground's folder has no CLAUDE.md, Dashboards' has a CRLF one. Both folders are in the git-ignored sandbox.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let outside = ''

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  outside = makeSandbox('T05.10')
})

test.afterAll(async () => {
  await run.stop()
  removeSandbox(outside)
})

const CR = String.fromCharCode(13)
const CRLF = CR + String.fromCharCode(10)
const FIXTURE_TEXT = ['# Dashboards', '', 'A fixture project.', '', '- Keep charts readable.', '- Use the shared colours.', ''].join(CRLF)

async function claudeMd(id: string) {
  const folder = (await run.state()).projects.find((p) => p.id === id)!.folder
  return path.join(folder, 'CLAUDE.md')
}

/** Puts both fixture files back as they start, so each test begins from the same disk. */
test.beforeEach(async () => {
  const dashboards = await claudeMd('p-dashboards')
  if (existsSync(dashboards)) chmodSync(dashboards, 0o644)
  writeFileSync(dashboards, FIXTURE_TEXT)
  rmSync(await claudeMd('p-playground'), { force: true })
})

/** Writes `text` over the file as another program would: new content, and a modified time that is later than any the page has seen. */
function changeOnDisk(file: string, text: string) {
  writeFileSync(file, text)
  utimesSync(file, new Date(), new Date(Date.now() + 10_000))
}

const editor = (page: Page) => page.getByRole('textbox', { name: 'CLAUDE.md' })
const toasts = (page: Page) => page.locator('.cc-toast-region')

test('T05.05 create writes nothing until Save (AC 1)', async ({ page }) => {
  const file = await claudeMd('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await expect(page.getByRole('heading', { name: 'This folder has no CLAUDE.md yet' })).toBeVisible()
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await expect(editor(page)).toHaveValue(/## About[\s\S]*## How to work here[\s\S]*## Don't/)
  await expect(editor(page)).toBeFocused()
  expect(existsSync(file)).toBe(false)
  await page.keyboard.press('Control+s')
  await expect(toasts(page)).toContainText('Created CLAUDE.md in the project folder')
  expect(existsSync(file)).toBe(true)
  const bytes = readFileSync(file, 'utf8')
  expect(bytes).toContain('## About')
  // A new file gets the platform's line endings: CRLF on Windows.
  expect(bytes.includes(CRLF)).toBe(process.platform === 'win32')
  expect(existsSync(path.join(path.dirname(file), '.git'))).toBe(false)
})

test('T05.05 the board header updates after the first save (no reload, no focus event) (AC 8)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  await page.evaluate(() => ((window as unknown as { kept: boolean }).kept = true))
  await page.getByRole('link', { name: 'Create CLAUDE.md' }).click()
  await expect(page).toHaveURL(/\/projects\/p-playground\/context$/)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(toasts(page)).toContainText('Created CLAUDE.md in the project folder')
  // On this page the header's tag changes at once.
  await expect(page.getByRole('link', { name: 'CLAUDE.md, open in Context' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create CLAUDE.md' })).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await expect(page.getByRole('link', { name: 'CLAUDE.md, open in Context' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create CLAUDE.md' })).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)
})

test('T05.05 a CRLF file keeps its CRLF when edited and saved with Ctrl+S (AC 2)', async ({ page }) => {
  const file = await claudeMd('p-dashboards')
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await expect(editor(page)).toHaveValue(FIXTURE_TEXT.split(CRLF).join('\n'))
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await editor(page).click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('- A new line.\nAnd another.\n')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect(toasts(page)).toContainText('Saved CLAUDE.md')
  const saved = readFileSync(file, 'utf8')
  expect(saved).toBe(FIXTURE_TEXT + '- A new line.' + CRLF + 'And another.' + CRLF)
  expect(saved.replaceAll(CRLF, '').includes('\n')).toBe(false)
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await expect(editor(page)).toBeFocused()
})

test('T05.05 a file changed on disk asks first; the disk text is kept unless Overwrite is chosen (AC 3)', async ({ page }) => {
  const file = await claudeMd('p-dashboards')
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await editor(page).fill('My version\n')
  const elsewhere = 'Changed elsewhere' + CRLF
  changeOnDisk(file, elsewhere)
  await page.getByRole('button', { name: 'Save' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'CLAUDE.md changed on disk' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  expect(readFileSync(file, 'utf8')).toBe(elsewhere)

  // Cancel keeps both texts.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(editor(page)).toHaveValue('My version\n')
  expect(readFileSync(file, 'utf8')).toBe(elsewhere)

  // Load the disk version shows the file as it is and writes nothing.
  await page.getByRole('button', { name: 'Save' }).click()
  await dialog.getByRole('button', { name: 'Load the disk version' }).click()
  await expect(editor(page)).toHaveValue('Changed elsewhere\n')
  await expect(editor(page)).toBeFocused()
  expect(readFileSync(file, 'utf8')).toBe(elsewhere)

  // Overwrite replaces it, in the file's CRLF.
  await editor(page).fill('Mine again\n')
  const second = 'Changed once more' + CRLF
  changeOnDisk(file, second)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeVisible()
  expect(readFileSync(file, 'utf8')).toBe(second)
  await dialog.getByRole('button', { name: 'Overwrite' }).click()
  await expect(toasts(page)).toContainText('Saved CLAUDE.md')
  expect(readFileSync(file, 'utf8')).toBe('Mine again' + CRLF)
  await expect(editor(page)).toBeFocused()
})

test('T05.05 unsaved changes and the Board tab: the Discard dialog asks first (AC 4)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await editor(page).fill('Edited\n')
  const board = page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ })
  await board.click()
  const dialog = page.getByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await expect(page).toHaveURL(/\/context$/)
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(editor(page)).toHaveValue('Edited\n')
  await expect(board).toBeFocused()

  // The sidebar is guarded too.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  expect(readFileSync(await claudeMd('p-dashboards'), 'utf8')).toBe(FIXTURE_TEXT)
})

test('T05.05 saved changes leave the page without a question (negative)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await editor(page).fill('Saved first\n')
  await page.keyboard.press('Control+s')
  await expect(toasts(page)).toContainText('Saved CLAUDE.md')
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

test('T05.05 a read-only file shows the reason and keeps the text (negative)', async ({ page }) => {
  const file = await claudeMd('p-dashboards')
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await editor(page).fill('Cannot be written\n')
  chmodSync(file, 0o444)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't write the file" })).toBeVisible()
  await expect(editor(page)).toHaveValue('Cannot be written\n')
  chmodSync(file, 0o644)
  expect(readFileSync(file, 'utf8')).toBe(FIXTURE_TEXT)
})

test('T05.05 a project whose folder is missing says so and offers no Create CLAUDE.md (BUG-040)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-acme/context`)
  await expect(page.getByRole('region', { name: 'CLAUDE.md' }).getByRole('alert')).toContainText("This project's folder isn't on this machine any more.")
  await expect(page.getByRole('button', { name: 'Create CLAUDE.md' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'CLAUDE.md' }).getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /CLAUDE.md/ })).toHaveCount(0)
})

const tabLink = (page: Page, name: RegExp) => page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name })

test('T05.05 switching tabs keeps focus on the active tab (AC 9)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards`)
  for (const how of ['Enter', 'click'] as const) {
    await tabLink(page, /^Context/).focus()
    if (how === 'Enter') await page.keyboard.press('Enter')
    else await tabLink(page, /^Context/).click()
    await expect(page).toHaveURL(/\/context$/)
    await expect(tabLink(page, /^Context/)).toBeFocused()
    await expect(tabLink(page, /^Context/)).toHaveAttribute('aria-current', 'page')
    // The file is read after the page shows, so wait for the editor before tabbing into it.
    await expect(editor(page)).toBeVisible()
    // The Claude sessions tab (T16.05) comes after Context, then the editor.
    await page.keyboard.press('Tab')
    await expect(tabLink(page, /^Claude sessions/)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(editor(page)).toBeFocused()

    await tabLink(page, /^Board/).focus()
    if (how === 'Enter') await page.keyboard.press('Enter')
    else await tabLink(page, /^Board/).click()
    await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
    await expect(tabLink(page, /^Board/)).toBeFocused()
    await expect(tabLink(page, /^Board/)).toHaveAttribute('aria-current', 'page')
    // The Context and Claude sessions tabs come next, then the first card.
    await page.keyboard.press('Tab')
    await expect(tabLink(page, /^Context/)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(tabLink(page, /^Claude sessions/)).toBeFocused()
    await expect(page.locator('.cc-board .cc-task').first()).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.locator('.cc-board :focus')).toHaveCount(1)
  }
})

test('T05.05 Discard or Keep editing from the Board tab leaves focus on the Board tab (AC 10)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards/context`)
  await editor(page).fill('Edited\n')
  const dialog = page.getByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
  await tabLink(page, /^Board/).click()
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(tabLink(page, /^Board/)).toBeFocused()
  await expect(editor(page)).toHaveValue('Edited\n')
  await tabLink(page, /^Board/).click()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
  await expect(tabLink(page, /^Board/)).toBeFocused()
})

test('T05.05 no focus move on load or sidebar navigation (AC 11, negative)', async ({ page }) => {
  for (const url of ['/projects/p-dashboards/context', '/projects/p-dashboards']) {
    await page.goto(`${run.url}${url}`)
    await expect(tabLink(page, /^Board/)).toBeVisible()
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await expect(page.locator('main#cc-main')).toBeFocused()
})

const dialogOf = (page: Page) => page.getByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })

/** Context reached from the Board, with a line added. */
async function dirtyFromBoard(page: Page) {
  await page.goto(`${run.url}/projects/p-dashboards`)
  await tabLink(page, /^Context/).click()
  await expect(page).toHaveURL(/\/context$/)
  await editor(page).fill('Edited\n')
}

test('T05.10 Back from a dirty editor asks first (AC 1)', async ({ page }) => {
  await dirtyFromBoard(page)
  await page.goBack()
  await expect(dialogOf(page)).toBeVisible()
  await expect(dialogOf(page).getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await expect(page).toHaveURL(/\/projects\/p-dashboards\/context$/)
  await expect(dialogOf(page)).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/shots/T05.10-back-dialog-light.png' })
  await dialogOf(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(editor(page)).toHaveValue('Edited\n')
  await expect(editor(page)).toBeFocused()
  await expect(page).toHaveURL(/\/context$/)
  await page.goBack()
  await dialogOf(page).getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
  await expect(page.locator('main#cc-main')).toBeFocused()
  expect(readFileSync(await claudeMd('p-dashboards'), 'utf8')).toBe(FIXTURE_TEXT)
})

test('T05.10 Create project while dirty asks first (AC 2)', async ({ page }) => {
  const folder = path.join(outside, 'Guarded New Project')
  mkdirSync(folder, { recursive: true })
  await dirtyFromBoard(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'New project' }).click()
  const form = page.getByRole('dialog', { name: 'New project' })
  await form.getByRole('textbox', { name: 'Folder' }).fill(folder)
  await form.getByRole('textbox', { name: 'Folder' }).press('Tab')
  await form.getByRole('button', { name: 'Create project' }).click()
  await expect(dialogOf(page)).toBeVisible()
  await expect(page).toHaveURL(/\/projects\/p-dashboards\/context$/)
  await dialogOf(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(editor(page)).toHaveValue('Edited\n')
  await expect(page).toHaveURL(/\/projects\/p-dashboards\/context$/)
})

test('T05.10 a link asks once (AC 3)', async ({ page }) => {
  await dirtyFromBoard(page)
  await tabLink(page, /^Board/).click()
  await expect(dialogOf(page)).toHaveCount(1)
  await dialogOf(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(dialogOf(page)).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click()
  await expect(dialogOf(page)).toHaveCount(1)
  await dialogOf(page).getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(page.locator('main#cc-main')).toBeFocused()
  await expect(dialogOf(page)).toHaveCount(0)
})

test('T05.10 clean editor: Back and links go through (AC 4, negative)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-dashboards`)
  await tabLink(page, /^Context/).click()
  await expect(editor(page)).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
  await tabLink(page, /^Context/).click()
  await expect(editor(page)).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

test('T05.10 a reload or closing the tab still gets the browser question while dirty (AC 5)', async ({ page }) => {
  await dirtyFromBoard(page)
  const asked = new Promise<string>((resolve) =>
    page.once('dialog', async (d) => {
      resolve(d.type())
      await d.dismiss()
    }),
  )
  // Dismissing the question keeps the page, so the reload never finishes.
  await page.reload({ timeout: 2000 }).catch(() => undefined)
  expect(await asked).toBe('beforeunload')
})

test('T05.12 new CLAUDE.md: Board tab asks once; Discard leaves and writes nothing (AC 1, AC 2, AC 4)', async ({ page }) => {
  const file = await claudeMd('p-playground')
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  const board = page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ })
  await board.click()
  const dialog = page.getByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
  await expect(page.getByRole('alertdialog')).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await expect(page).toHaveURL(/\/context$/)
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(editor(page)).toHaveValue(/## About/)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Discard' }).click()
  await expect(page).toHaveURL(`${run.url}/`)
  expect(existsSync(file)).toBe(false)
  await page.goto(`${run.url}/projects/p-playground/context`)
  await expect(page.getByRole('heading', { name: 'This folder has no CLAUDE.md yet' })).toBeVisible()

  // The card's own Discard is the explicit one: no question, focus back on Create.
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Create CLAUDE.md' })).toBeFocused()
})

test('T05.12 new CLAUDE.md: reload gets the browser question (AC 3)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await expect(editor(page)).toBeVisible()
  const asked = new Promise<string>((resolve) =>
    page.once('dialog', async (d) => {
      resolve(d.type())
      await d.dismiss()
    }),
  )
  await page.reload({ timeout: 2000 }).catch(() => undefined)
  expect(await asked).toBe('beforeunload')
})

test('T05.12 saved new CLAUDE.md and never-opened editor leave without a question (AC 5, AC 6)', async ({ page }) => {
  const board = page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ })
  await page.goto(`${run.url}/projects/p-playground/context`)
  await expect(page.getByRole('heading', { name: 'This folder has no CLAUDE.md yet' })).toBeVisible()
  await board.click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.goto(`${run.url}/projects/p-playground/context`)
  await page.getByRole('button', { name: 'Create CLAUDE.md' }).click()
  await page.keyboard.press('Control+s')
  await expect(toasts(page)).toContainText('Created CLAUDE.md in the project folder')
  await board.click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})
