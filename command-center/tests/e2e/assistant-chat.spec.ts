import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` store with the stub claude (ADR-011). The stub answers a schema call with the `#reply:<json>` in the message.
// Each test gets its own server, because each one files, undoes or fails a message.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop()
})

const FILE_GLOBEX = `Globex moved the kickoff #reply:${JSON.stringify({ reply: 'Filed it.', add: [{ client: 'Globex', text: 'Kickoff moved to Monday.' }], newClients: [] })}`

const open = async (page: Page) => {
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { level: 3, name: 'Globex' })).toBeVisible()
}

const globex = (page: Page) => page.getByRole('region', { name: 'Globex', exact: true })
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message' })

test('T10.03 message shows at once, composer disabled, then the reply and a receipt', async ({ page }) => {
  await open(page)
  const panel = page.getByRole('region', { name: 'Assistant' })
  await expect(panel.getByText('Tell me what happened this week.')).toBeVisible()
  await composer(page).fill(FILE_GLOBEX)
  await composer(page).press('Enter')
  await expect(panel.getByText(FILE_GLOBEX)).toBeVisible()
  await expect(composer(page)).toBeDisabled()
  await expect(panel.getByText('Assistant is writing…')).toBeVisible()

  await expect(panel.getByText('Filed it.')).toBeVisible()
  await expect(panel.getByText('Filed under Globex:')).toBeVisible()
  await expect(composer(page)).toBeEnabled()
  await expect(composer(page)).toBeFocused()
  await expect(globex(page).getByText('Kickoff moved to Monday.')).toBeVisible()
})

test('T10.03 Undo on a receipt removes the note and the receipt reads Undone', async ({ page }) => {
  await open(page)
  await composer(page).fill(FILE_GLOBEX)
  await composer(page).press('Enter')
  const undo = page.getByRole('button', { name: 'Undo: Kickoff moved to Monday.' })
  await undo.click()
  await expect(page.getByText('Undone.')).toBeVisible()
  await expect(undo).toHaveCount(0)
  await expect(globex(page).getByText('Kickoff moved to Monday.')).toHaveCount(0)
  const book = (await run.state()).notebooks[0]!
  expect(book.entries.some((e) => e.text === 'Kickoff moved to Monday.')).toBe(false)
})

test('T10.03 Undo after the note was edited by hand removes it as edited', async ({ page }) => {
  await open(page)
  await composer(page).fill(FILE_GLOBEX)
  await composer(page).press('Enter')
  await expect(page.getByText('Filed under Globex:')).toBeVisible()
  await globex(page).getByRole('listitem').filter({ hasText: 'Kickoff moved to Monday.' }).getByRole('button', { name: 'Edit note' }).click()
  await page.getByRole('textbox', { name: 'Note' }).fill('Kickoff moved to Tuesday.')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Undo: Kickoff moved to Tuesday.' }).click()
  await expect(page.getByText('Undone.')).toBeVisible()
  await expect(globex(page).getByText('Kickoff moved to Tuesday.')).toHaveCount(0)
})

test('T10.03 with the Assistant unavailable the message shows Not sent · Try again and the text is kept', async ({ page }) => {
  await open(page)
  const text = 'Globex called #scenario:error'
  await composer(page).fill(text)
  await composer(page).press('Enter')
  const panel = page.getByRole('region', { name: 'Assistant' })
  await expect(panel.getByText(/Not sent/)).toBeVisible()
  await expect(panel.getByText(text)).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(composer(page)).toBeEnabled()
  expect((await run.state()).notebooks[0]!.entries.some((e) => e.raw === text)).toBe(false)
})

test('T10.03 scrolled up in the log, a new reply shows a New message pill and does not move the log', async ({ page }) => {
  await open(page)
  for (let i = 1; i <= 6; i++) {
    await composer(page).fill(`Note ${i} #reply:${JSON.stringify({ reply: `Reply number ${i} with enough words to make the bubble wrap onto a second line.`, add: [], newClients: [] })}`)
    await composer(page).press('Enter')
    await expect(page.getByText(`Reply number ${i} `)).toBeVisible()
    await expect(composer(page)).toBeEnabled()
  }
  const log = page.getByRole('log', { name: 'Messages' })
  await expect.poll(() => log.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  const pill = page.getByRole('button', { name: 'New message' })
  // Juan's own message scrolls the log to the end, so he reads upward once it is sent and before the reply lands.
  await composer(page).fill(`Seven #reply:${JSON.stringify({ reply: 'Reply seven.', add: [], newClients: [] })}`)
  await composer(page).press('Enter')
  await expect(composer(page)).toBeDisabled()
  await log.evaluate((el) => (el.scrollTop = 0))
  await expect(page.getByText('Reply seven.')).toBeAttached()
  await expect(pill).toBeVisible()
  expect(await log.evaluate((el) => el.scrollTop)).toBeLessThan(40)
  await pill.click()
  await expect(pill).toHaveCount(0)
  expect(await log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(25)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T10.03 a11y the Weekly page with a receipt and a failed message in ${colorScheme} has no axe violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await composer(page).fill(FILE_GLOBEX)
    await composer(page).press('Enter')
    await expect(page.getByText('Filed under Globex:')).toBeVisible()
    await composer(page).fill('Globex called #scenario:error')
    await composer(page).press('Enter')
    await expect(page.getByText(/Not sent/)).toBeVisible()
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T10.03 focus never falls to body after Undo or Try again by keyboard', async ({ page }) => {
  await open(page)
  const log = page.getByRole('log', { name: 'Messages' })
  await composer(page).fill(FILE_GLOBEX)
  await composer(page).press('Enter')
  const undo = page.getByRole('button', { name: 'Undo: Kickoff moved to Monday.' })
  await undo.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Undone.')).toBeVisible()
  await expect(log).toBeFocused()

  await composer(page).fill('Globex called #scenario:error')
  await composer(page).press('Enter')
  const again = page.getByRole('button', { name: 'Try again' })
  await again.focus()
  await page.keyboard.press('Enter')
  await expect(log).toBeFocused()
  await expect(page.getByText(/Not sent/)).toBeVisible()
  await expect(composer(page)).toBeEnabled()
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
})

const FILE_TWO = `Globex and Initech news #reply:${JSON.stringify({ reply: 'Filed both.', add: [{ client: 'Globex', text: 'Kickoff moved to Monday.' }, { client: 'Initech', text: 'Budget approved.' }], newClients: [] })}`

test('T10.08 Undo waits while unreachable', async ({ page }) => {
  await open(page)
  await composer(page).fill(FILE_TWO)
  await composer(page).press('Enter')
  const undos = page.getByRole('button', { name: /^Undo: / })
  await expect(undos).toHaveCount(2)
  await expect(undos.first()).toBeEnabled()

  const undoRequests: string[] = []
  page.on('request', (r) => r.url().includes('/api/notebook/undo-filed') && undoRequests.push(r.url()))
  const port = Number(new URL(run.url).port)
  await run.stop()
  for (const undo of await undos.all()) {
    await expect(undo).toBeDisabled({ timeout: 30_000 })
    await expect(undo).toHaveAttribute('title', "Can't save: Command Center's server isn't reachable.")
    await undo.click({ force: true })
  }
  expect(undoRequests).toEqual([])
  await expect(page.getByText('Undone.')).toHaveCount(0)
  await expect(globex(page).getByText('Kickoff moved to Monday.')).toBeVisible()

  // The server comes back (a fresh store: the earlier receipts are gone), a new reply files a note, and its Undo works.
  run = await startFixtureServer('default', port)
  await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 30_000 })
  await expect(composer(page)).toBeEnabled({ timeout: 30_000 })
  await composer(page).fill(FILE_GLOBEX)
  await composer(page).press('Enter')
  const undo = page.getByRole('button', { name: 'Undo: Kickoff moved to Monday.' })
  await expect(undo).toBeEnabled()
  await expect(undo).not.toHaveAttribute('title')
  await undo.click()
  await expect(page.getByText('Undone.')).toBeVisible()
  await expect(globex(page).getByText('Kickoff moved to Monday.')).toHaveCount(0)
})
