import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The `default` store: Acme has 1 note and Globex 2 this week, Initech and Umbrella Health 1 each last week, and the removed Hooli Old 1 three weeks ago.
// Each test gets its own server, because every test changes the notebook.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop()
})

const open = async (page: Page) => {
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { level: 3, name: 'Acme Corp' })).toBeVisible()
}

const notesOf = (page: Page, client: string) => page.getByRole('region', { name: client, exact: true }).locator('.cc-notes__item')

test('T10.04 delete a note and Undo puts it back with its wording', async ({ page }) => {
  await open(page)
  const acme = notesOf(page, 'Acme Corp')
  const book = (await run.state()).notebooks[0]!
  const wording = book.entries.find((e) => e.clientId === book.clients.find((c) => c.name === 'Acme Corp')!.id)!.text
  await expect(acme.first()).toContainText(wording)
  await acme.first().getByRole('button', { name: /^Edit note/ }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Note deleted' })).toBeVisible()
  await expect(acme).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Acme Corp', exact: true })).toContainText('Nothing this week.')

  await page.getByRole('button', { name: /^Undo/ }).click()
  await expect(acme).toHaveCount(1)
  await expect(acme.first()).toContainText(wording)
  const stored = (await run.state()).notebooks[0]!
  const back = stored.entries.find((e) => e.text === wording)!
  expect(stored.clients.find((c) => c.id === back.clientId)?.name).toBe('Acme Corp')
})

test('T10.04 moving a note to Globex shows it there and says so', async ({ page }) => {
  await open(page)
  await notesOf(page, 'Acme Corp').first().getByRole('button', { name: /^Edit note/ }).click()
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'Globex' })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Moved to Globex' })).toBeVisible()
  await expect(notesOf(page, 'Globex')).toHaveCount(3)
  await expect(notesOf(page, 'Acme Corp')).toHaveCount(0)
  // QA10.04-03: focus is on the moved note's pen in its new card, not lost to the page.
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('section')?.getAttribute('aria-label'))).toBe('Globex')
  await expect(page.locator(':focus')).toHaveAccessibleName(/^Edit note/)
})

test('T10.04 after Delete focus goes to a neighbour or the card heading, and Undo puts it on the restored note', async ({ page }) => {
  await open(page)
  const inMain = () => page.evaluate(() => !!document.activeElement?.closest('main'))
  const globex = notesOf(page, 'Globex')
  await globex.first().getByRole('button', { name: /^Edit note/ }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(globex).toHaveCount(1)
  await expect(page.locator(':focus')).toHaveAccessibleName(/^Edit note/)
  expect(await page.evaluate(() => document.activeElement?.closest('section')?.getAttribute('aria-label'))).toBe('Globex')

  await globex.first().getByRole('button', { name: /^Edit note/ }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(globex).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 3, name: 'Globex' })).toBeFocused()
  expect(await inMain()).toBe(true)

  await page.getByRole('button', { name: /^Undo/ }).click()
  await expect(globex).toHaveCount(1)
  await expect(page.locator(':focus')).toHaveAccessibleName(/^Edit note/)
})

test('T10.04 editing the words keeps the note in place, Escape cancels and the pen gets focus back', async ({ page }) => {
  await open(page)
  const note = notesOf(page, 'Acme Corp').first()
  await note.getByRole('button', { name: /^Edit note/ }).click()
  const box = page.getByLabel('Note', { exact: true })
  await expect(box).toBeFocused()
  await box.fill('Changed my mind.')
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect(note.getByRole('button', { name: /^Edit note/ })).toBeFocused()
  await expect(note).not.toContainText('Changed my mind.')

  await note.getByRole('button', { name: /^Edit note/ }).click()
  await page.getByLabel('Note', { exact: true }).fill('Asked for a call.\nSecond line.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(notesOf(page, 'Acme Corp').first()).toContainText('Second line.')
  const entry = (await run.state()).notebooks[0]!.entries.find((e) => e.text.includes('Second line.'))!
  expect(entry.raw).not.toContain('Second line.')
})

test('T10.04 a duplicate client name shows the error and adds nothing; a removal can be undone', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Notebook settings and clients' }).click()
  await page.getByRole('menuitem', { name: 'Clients' }).click()
  const dialog = page.getByRole('dialog', { name: 'Clients' })
  await dialog.getByLabel('Add a client').fill('acme corp')
  await dialog.getByRole('button', { name: 'Add' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('acme corp is already in the list.')
  await expect(dialog.getByLabel('Client name')).toHaveCount(4)

  await dialog.getByLabel('Add a client').fill('Hooli')
  await dialog.getByRole('button', { name: 'Add' }).click()
  await expect(dialog.getByLabel('Client name')).toHaveCount(5)

  await dialog.getByRole('button', { name: 'Remove Initech' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Removed Initech. Past notes keep it.' })).toBeVisible()
  await expect(dialog.getByLabel('Client name')).toHaveCount(4)
  // QA10.04-01: focus stays in the dialog (the next row), so Escape still works; Undo puts it on the restored row.
  await expect(dialog.getByLabel('Client name').nth(2)).toBeFocused()
  await page.getByRole('button', { name: /^Undo/ }).click()
  await expect(dialog.getByLabel('Client name')).toHaveCount(5)
  await expect(dialog.locator('input[value="Initech"]')).toBeFocused()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Notebook settings and clients' })).toBeFocused()
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Acme Corp', 'Globex', 'Initech', 'Umbrella Health', 'Hooli'])
})

test('T10.04 removing the last client in the list keeps focus in the dialog (Add field)', async ({ browser }) => {
  const empty = await startFixtureServer('empty')
  try {
    const page = await (await browser.newContext()).newPage()
    await page.goto(`${empty.url}/notebooks/weekly-sync`)
    await page.getByRole('button', { name: 'Add client' }).click()
    const dialog = page.getByRole('dialog', { name: 'Clients' })
    await dialog.getByLabel('Add a client').fill('Solo')
    await page.keyboard.press('Enter')
    await expect(dialog.getByLabel('Client name')).toHaveCount(1)
    await dialog.getByRole('button', { name: 'Remove Solo' }).click()
    await expect(dialog.getByLabel('Client name')).toHaveCount(0)
    await expect(dialog.getByLabel('Add a client')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  } finally {
    await empty.stop()
  }
})

test('T10.04 the ⋯ menu: arrows move between items and Escape returns focus to the button', async ({ page }) => {
  await open(page)
  const button = page.getByRole('button', { name: 'Notebook settings and clients' })
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Assistant instructions' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Clients' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('menuitem', { name: 'Assistant instructions' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(button).toBeFocused()
})

test('T10.04 Assistant instructions: edit and Save, then Reset to default; the length is capped', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Notebook settings and clients' }).click()
  await page.getByRole('menuitem', { name: 'Assistant instructions' }).click()
  const dialog = page.getByRole('dialog', { name: 'Assistant instructions' })
  const box = dialog.getByLabel('Instructions')
  await expect(box).toHaveAttribute('maxlength', '20000')
  // QA10.04-02: the box is monospace, like the --font-mono token.
  const families = await box.evaluate((el) => [getComputedStyle(el).fontFamily, getComputedStyle(document.documentElement).getPropertyValue('--font-mono')])
  expect(families[0].split(',')[0]).toBe(families[1].split(',')[0].trim())
  await expect(dialog).toContainText('of 20,000 characters')
  await box.fill('Always answer in Spanish.')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Instructions saved. They apply from your next message.' })).toBeVisible()
  expect((await run.state()).notebooks[0]!.instructions).toBe('Always answer in Spanish.')

  await page.getByRole('button', { name: 'Notebook settings and clients' }).click()
  await page.getByRole('menuitem', { name: 'Assistant instructions' }).click()
  await expect(box).toHaveValue('Always answer in Spanish.')
  await dialog.getByRole('button', { name: 'Reset to default' }).click()
  await expect(box).toHaveValue(/^# Weekly sync notes assistant/)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => (await run.state()).notebooks[0]!.instructions).toBe('')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T10.04 a11y with a note being edited and both dialogs open in ${colorScheme}`, async ({ page }) => {
    await readyForAxe(page, colorScheme, () => open(page))
    await notesOf(page, 'Globex').first().getByRole('button', { name: /^Edit note/ }).click()
    await page.screenshot({ path: `test-results/shots/T10.04-note-editor-${colorScheme}.png` })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')

    for (const [item, dialogName] of [['Clients', 'Clients'], ['Assistant instructions', 'Assistant instructions']] as const) {
      await page.getByRole('button', { name: 'Notebook settings and clients' }).click()
      await page.getByRole('menuitem', { name: item }).click()
      const dialog = page.getByRole('dialog', { name: dialogName })
      await expect(dialog).toBeVisible()
      await page.screenshot({ animations: 'disabled', path: `test-results/shots/T10.04-${item === 'Clients' ? 'clients' : 'instructions'}-${colorScheme}.png` })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
  })
}

test('T10.04 the pen is always visible on touch', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } })
  const page = await context.newPage()
  await open(page)
  await expect(notesOf(page, 'Acme Corp').first().getByRole('button', { name: /^Edit note/ })).toBeVisible()
  expect(await notesOf(page, 'Acme Corp').first().getByRole('button', { name: /^Edit note/ }).evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  await context.close()
})
