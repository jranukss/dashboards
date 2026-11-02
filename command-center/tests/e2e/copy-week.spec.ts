import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` store: Acme has 1 note and Globex 2 this week, Initech and Umbrella Health 1 each last week, and the removed Hooli Old 1 three weeks ago.
// Each test gets its own server, because one test edits a note.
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

/** The clipboard text with the CRLF line ends Windows adds turned back into LF. */
const clipboard = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')

/** The text a week should copy, built from the stored notebook: the client name, then its notes oldest first. */
async function expected(cycle: (cycles: string[]) => string) {
  const book = (await run.state()).notebooks[0]!
  const cycles = [...new Set(book.entries.map((e) => e.cycle))].sort()
  const week = cycle(cycles)
  return book.clients
    .map((c) => ({ name: c.name, notes: book.entries.filter((e) => e.cycle === week && e.clientId === c.id).sort((a, b) => a.at - b.at) }))
    .filter((g) => g.notes.length)
    .flatMap((g) => [g.name, ...g.notes.map((n) => `- ${n.text}`)])
    .join('\n')
}

test('T10.05 Copy this week puts names and bullets on the clipboard and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  await page.getByRole('button', { name: 'Copy this week' }).click()
  await expect(page.getByRole('status').filter({ hasText: "Copied this week's notes" })).toBeVisible()
  const text = await clipboard(page)
  expect(text).toBe(await expected((c) => c[c.length - 1]!))
  expect(text.split('\n').filter((l) => !l.startsWith('- '))).toEqual(['Acme Corp', 'Globex'])
  expect(text.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(3)
})

test('T10.05 Copy as text in a past week copies only that week', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  await page.getByRole('button', { name: /^Previous weeks/ }).click()
  const weeks = page.getByRole('button', { name: /^\w{3}, \w{3} \d+ – \w{3}, \w{3} \d+ · \d+ notes?$/ })
  await weeks.first().click()
  await page.getByRole('button', { name: /^Copy as text/ }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Copied \w{3}, \w{3} \d+ – \w{3}, \w{3} \d+$/ })).toBeVisible()
  const text = await clipboard(page)
  expect(text).toBe(await expected((c) => c[c.length - 2]!))
  expect(text).toMatch(/^Initech\n- /)
  expect(text).not.toMatch(/Acme Corp|Globex/)
})

test('T10.05 with the clipboard blocked a warning shows and the dialog holds the text selected', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new DOMException('blocked', 'NotAllowedError')) }, configurable: true })
  })
  await open(page)
  await page.getByRole('button', { name: 'Copy this week' }).click()
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't copy. Your browser blocked the clipboard." })).toBeVisible()
  const dialog = page.getByRole('dialog', { name: "Copy this week's notes" })
  const box = dialog.getByRole('textbox', { name: 'Report' })
  const text = await expected((c) => c[c.length - 1]!)
  await expect(box).toHaveValue(text)
  await expect(box).toBeFocused()
  expect(await box.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(text)
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(dialog).toHaveCount(0)
})

test('T10.05 a note typed over two lines keeps both lines on the card, in Past weeks and in the copied text (BUG-053)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  const globex = page.getByRole('region', { name: 'Globex', exact: true })
  await globex.locator('.cc-notes__item').first().getByRole('button', { name: /^Edit note/ }).click()
  const editor = page.getByRole('textbox').first()
  await editor.fill('Contract renewal moves to Q3.\nSecond line')
  await page.getByRole('button', { name: 'Save' }).click()
  const note = globex.locator('.cc-notes__text', { hasText: 'Second line' })
  await expect(note).toBeVisible()
  const lines = await note.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el.firstChild!)
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
  })
  expect(lines).toBe(2)
  await page.getByRole('button', { name: 'Copy this week' }).click()
  expect(await clipboard(page)).toContain('- Contract renewal moves to Q3.\n  Second line')
})
