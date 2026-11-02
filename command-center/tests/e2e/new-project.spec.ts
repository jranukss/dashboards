import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { leastUsedColor } from '../../shared/projects.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { makeSandbox, removeSandbox } from '../fixtures/sandbox.ts'

// The `default` fixture store (R-Q-3). Every folder the fixtures use is under %TEMP%, which is never a project (R-PROJ-2),
// so the folders these tests create projects in live in the git-ignored test-results/sandbox.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let outside = ''

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  outside = makeSandbox('T05.03')
})

test.afterAll(async () => {
  await run.stop()
  removeSandbox(outside)
})

const folderIn = (name: string, files: Record<string, string> = {}) => {
  const dir = path.join(outside, name)
  mkdirSync(dir, { recursive: true })
  for (const [file, text] of Object.entries(files)) writeFileSync(path.join(dir, file), text)
  return dir
}

/** What the fixture printed, e.g. `Data folder (CC_DATA)  C:\...\data  (--store default)`. */
const printed = (label: string) => new RegExp(`${label.replace(/[()]/g, '\\$&')}\\s+(.+?)(?:\\s{2}\\(|\\r?\\n)`).exec(run.out())![1]

const projectFolder = async (id: string) => (await run.state()).projects.find((p) => p.id === id)!.folder

async function openDialog(page: Page, url = run.url) {
  await page.goto(`${url}/`)
  const opener = page.getByRole('button', { name: 'New project' })
  // Below 768 px the sidebar is a drawer behind Menu.
  if (!(await opener.isVisible())) await page.getByRole('button', { name: 'Menu' }).click()
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'New project' })
  await expect(dialog).toBeVisible()
  return { dialog, opener, folder: dialog.getByRole('textbox', { name: 'Folder' }), create: dialog.getByRole('button', { name: 'Create project' }) }
}

test('T05.03 missing folder: the error shows under Folder and nothing is created (AC 1, AC 12)', async ({ page }) => {
  const before = (await run.state()).projects.length
  const commands: string[] = []
  page.on('request', (r) => r.url().endsWith('/api/commands') && commands.push(r.url()))
  const { dialog, folder, create } = await openDialog(page)
  await create.click()
  await expect(dialog.getByText('Choose a folder for the project.')).toBeVisible()
  await expect(folder).toBeFocused()
  await folder.fill('C:\\nope\\nothing')
  await folder.press('Tab')
  await expect(dialog.getByRole('alert')).toHaveText("That folder isn't on this machine")
  await create.click()
  await expect(dialog.getByRole('alert')).toHaveText("That folder isn't on this machine")
  expect(commands).toEqual([])
  expect((await run.state()).projects).toHaveLength(before)
})

test('T05.03 instructions are written to CLAUDE.md exactly, and no .git appears (AC 3, AC 6, AC 2 name/colour)', async ({ page }) => {
  const dir = folderIn('Be Brief Project')
  const { dialog, folder, create, opener } = await openDialog(page)
  await expect(folder).toBeFocused()
  await folder.fill(dir)
  await folder.press('Tab')
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await expect(name).toHaveValue('Be Brief Project')
  const least = leastUsedColor((await run.state()).projects)
  await expect(dialog.getByRole('radio', { checked: true })).toHaveAccessibleName(new RegExp(`^${least}$`, 'i'))
  await dialog.getByRole('textbox', { name: 'Instructions for Claude' }).fill('Be brief.')
  await create.click()
  await expect(page).toHaveURL(/\/projects\/[^/]+$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Be Brief Project' })).toBeVisible()
  const toast = page.locator('.cc-toast-region')
  await expect(toast).toContainText('Created Be Brief Project')
  // Focus went back to the opener; the toast never took it (AC 6).
  await expect(opener).toBeFocused()
  await expect(toast.locator(':focus')).toHaveCount(0)
  expect(readFileSync(path.join(dir, 'CLAUDE.md'))).toEqual(Buffer.from('Be brief.', 'utf8'))
  expect(existsSync(path.join(dir, '.git'))).toBe(false)
  expect(readdirSync(dir)).toEqual(['CLAUDE.md'])
})

test('T05.03 a folder used by an archived project offers Unarchive, which opens its board (AC 4)', async ({ page }) => {
  const { dialog, folder } = await openDialog(page)
  await folder.fill(await projectFolder('p-oldsite'))
  await folder.press('Tab')
  await expect(dialog.getByRole('alert')).toHaveText('Old Site is archived. Unarchive it instead?')
  await dialog.getByRole('button', { name: 'Unarchive' }).click()
  await expect(page).toHaveURL(/\/projects\/p-oldsite$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.cc-toast-region')).toContainText('Unarchived Old Site')
  expect((await run.state()).projects.find((p) => p.id === 'p-oldsite')!.closedAt).toBeUndefined()
})

test('T05.03 a folder used by an active project names it with a link to its board', async ({ page }) => {
  const { dialog, folder } = await openDialog(page)
  await folder.fill(await projectFolder('p-dashboards'))
  await folder.press('Tab')
  await expect(dialog.getByRole('alert')).toHaveText('Dashboards already uses this folder.')
  await dialog.getByRole('link', { name: 'Open Dashboards' }).click()
  await expect(page).toHaveURL(/\/projects\/p-dashboards$/)
})

test('T05.03 a folder with a CLAUDE.md shows the note instead of Instructions (AC 9)', async ({ page }) => {
  const { dialog, folder } = await openDialog(page)
  await folder.fill(folderIn('Has Notes', { 'CLAUDE.md': '# Mine\r\n' }))
  await folder.press('Tab')
  await expect(dialog.getByText('This folder already has a CLAUDE.md. Edit it from the Context tab.')).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Instructions for Claude' })).toHaveCount(0)
})

test('T05.03 focus starts in Folder, Escape closes the dialog and focus returns to New project (AC 6)', async ({ page }) => {
  const { dialog, folder, opener } = await openDialog(page)
  await expect(folder).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('T05.03 the data folder is refused on blur and on Create project, in both spellings (AC 7)', async ({ page }) => {
  const data = printed('Data folder (CC_DATA)')
  const short = spawnSync('cmd.exe', ['/d', '/c', `for %I in ("${data}") do @echo %~sI`], { encoding: 'utf8', windowsVerbatimArguments: true }).stdout.trim()
  const before = (await run.state()).projects.length
  const commands: string[] = []
  page.on('request', (r) => r.url().endsWith('/api/commands') && commands.push(r.url()))
  const { dialog, folder, create } = await openDialog(page)
  for (const spelling of new Set([data, short])) {
    await folder.fill(spelling)
    await folder.press('Tab')
    await expect(dialog.getByRole('alert')).toHaveText('Pick a project folder, not a temporary folder.')
    await create.click()
    await expect(dialog.getByRole('alert')).toHaveText('Pick a project folder, not a temporary folder.')
  }
  expect(commands).toEqual([])
  expect((await run.state()).projects).toHaveLength(before)
})

test('T05.03 a typed Name is kept when another folder is chosen (AC 13)', async ({ page }) => {
  const { dialog, folder } = await openDialog(page)
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await folder.fill(folderIn('First Folder'))
  await folder.press('Tab')
  await expect(name).toHaveValue('First Folder')
  await name.fill('My name')
  await folder.fill(folderIn('Second Folder'))
  await folder.press('Tab')
  await expect(dialog.getByRole('textbox', { name: 'Instructions for Claude' })).toBeVisible()
  await expect(name).toHaveValue('My name')
})

test('T05.03 Browse with the picker not built yet shows the Field error, typing clears it, focus is on Browse (AC 5)', async ({ page }) => {
  const { dialog, folder } = await openDialog(page)
  const browse = dialog.getByRole('button', { name: 'Browse' })
  await browse.click()
  await expect(dialog.getByRole('alert')).toHaveText("Couldn't open the folder picker. Type or paste the folder path instead.")
  await expect(browse).toBeFocused()
  await folder.fill('C')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})

test.describe('with the picker set', () => {
  test('T05.03 CC_FOLDER_PICK_RESULT=error: Field error, cleared on typing, focus on Browse (AC 5)', async ({ page }) => {
    test.setTimeout(120_000)
    const picker = await startFixtureServer('default', undefined, { CC_FOLDER_PICK_RESULT: 'error' })
    try {
      const { dialog, folder } = await openDialog(page, picker.url)
      const browse = dialog.getByRole('button', { name: 'Browse' })
      await browse.click()
      await expect(dialog.getByRole('alert')).toHaveText("Couldn't open the folder picker. Type or paste the folder path instead.")
      await expect(browse).toBeFocused()
      await folder.fill('C:\\x')
      await expect(dialog.getByRole('alert')).toHaveCount(0)
    } finally {
      await picker.stop()
    }
  })

  test('T05.03 CC_FOLDER_PICK_RESULT=cancel changes nothing and focus is on Browse; a path fills Folder and Name', async ({ page }) => {
    test.setTimeout(180_000)
    const picked = folderIn('Picked One')
    const cancelling = await startFixtureServer('default', undefined, { CC_FOLDER_PICK_RESULT: 'cancel' })
    try {
      const { dialog, folder } = await openDialog(page, cancelling.url)
      await folder.fill('C:\\typed-before')
      await dialog.getByRole('button', { name: 'Browse' }).click()
      await expect(dialog.getByRole('button', { name: 'Browse' })).toBeFocused()
      await expect(folder).toHaveValue('C:\\typed-before')
    } finally {
      await cancelling.stop()
    }
    const choosing = await startFixtureServer('default', undefined, { CC_FOLDER_PICK_RESULT: picked })
    try {
      const { dialog, folder } = await openDialog(page, choosing.url)
      await dialog.getByRole('button', { name: 'Browse' }).click()
      await expect(folder).toHaveValue(picked)
      await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Picked One')
      await expect(dialog.getByRole('button', { name: 'Browse' })).toBeFocused()
    } finally {
      await choosing.stop()
    }
  })
})

// T05.11: the suggestions come from a stubbed list so the paths (one very long) are known.
const LONG_PATH = 'C:/Users/someone/Documents/clients/a-very-long-client-name/projects/an-even-longer-project-folder-name/packages/application-core'
async function openWithSuggestions(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.route('**/api/folders/suggestions', (r) =>
    r.fulfill({ json: [{ folder: 'C:/work/short', name: 'short', lastActivityAt: 2 }, { folder: LONG_PATH, name: 'application-core', lastActivityAt: 1 }] }),
  )
  const opened = await openDialog(page)
  await expect(opened.dialog.getByRole('list', { name: 'Folders Claude has worked in' }).getByRole('button')).toHaveCount(2)
  return opened
}

test('T05.11 suggestion paths are mono (AC 1)', async ({ page }) => {
  const { dialog } = await openWithSuggestions(page, { width: 1280, height: 900 })
  const fonts = await dialog.getByRole('list', { name: 'Folders Claude has worked in' }).getByRole('button').evaluateAll((els) => els.map((el) => getComputedStyle(el.firstElementChild!).fontFamily))
  expect(fonts).toHaveLength(2)
  for (const family of fonts) expect(family).toMatch(/^"?Geist Mono/)
})

test('T05.11 360 px: Folder input full width, Browse below, no sideways scroll (AC 2)', async ({ page }) => {
  const { dialog, folder } = await openWithSuggestions(page, { width: 360, height: 800 })
  const input = (await folder.boundingBox())!
  const browse = (await dialog.getByRole('button', { name: 'Browse' }).boundingBox())!
  // Layout edges (offsetLeft summed up the chain, offsetWidth): the bounding box is scaled while the dialog's opening animation runs.
  const edges = (el: Element) => {
    let left = 0
    for (let node = el as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) left += node.offsetLeft
    return { left, width: (el as HTMLElement).offsetWidth }
  }
  const [folderEdges, nameEdges] = [await folder.evaluate(edges), await dialog.getByRole('textbox', { name: 'Name' }).evaluate(edges)]
  expect(Math.abs(folderEdges.left - nameEdges.left)).toBeLessThanOrEqual(1)
  expect(Math.abs(folderEdges.width - nameEdges.width)).toBeLessThanOrEqual(1)
  expect(browse.y).toBeGreaterThanOrEqual(input.y + input.height)
  await folder.fill(LONG_PATH)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  const last = (await dialog.getByRole('list', { name: 'Folders Claude has worked in' }).getByRole('button').last().boundingBox())!
  expect(last.x + last.width).toBeLessThanOrEqual(360)
})

test('T05.11 1280 px: Folder and Browse on one row (AC 3)', async ({ page }) => {
  const { dialog, folder } = await openWithSuggestions(page, { width: 1280, height: 900 })
  const input = (await folder.boundingBox())!
  const browse = (await dialog.getByRole('button', { name: 'Browse' }).boundingBox())!
  expect(browse.x).toBeGreaterThanOrEqual(input.x + input.width)
  expect(browse.y + browse.height).toBeGreaterThan(input.y)
  expect(browse.y).toBeLessThan(input.y + input.height)
})

test('T05.11 sidebar links stay sans (AC 4)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${run.url}/`)
  const link = page.getByRole('navigation').getByRole('link').first()
  await expect(link).toBeVisible()
  expect(await link.evaluate((el) => getComputedStyle(el).fontFamily)).not.toMatch(/mono/i)
})

test('T05.11 Tab goes Folder, Browse, then each suggestion (AC 5)', async ({ page }) => {
  const { dialog, folder } = await openWithSuggestions(page, { width: 1280, height: 900 })
  await expect(folder).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Browse' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'C:/work/short' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: LONG_PATH })).toBeFocused()
})
