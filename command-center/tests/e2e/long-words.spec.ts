/// <reference lib="dom" />
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` store with the stub claude (ADR-011). Each test gets its own server, because each one edits or files a note.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop()
})

const LONG_NOTE = 'x'.repeat(300)

const open = async (page: Page) => {
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { level: 3, name: 'Globex' })).toBeVisible()
}

const globex = (page: Page) => page.getByRole('region', { name: 'Globex', exact: true })

/** Edits Globex's first note to hold `text` and saves it. */
const setNote = async (page: Page, text: string) => {
  await globex(page).locator('.cc-notes__item').first().getByRole('button', { name: /^Edit note/ }).click()
  await page.getByRole('textbox').first().fill(text)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(globex(page).locator('.cc-notes__text', { hasText: text })).toBeVisible()
}

const noReflowOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

test('T10.09 long note wraps at 360 px, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  await setNote(page, LONG_NOTE)
  expect(await noReflowOverflow(page)).toBe(360)
  const note = globex(page).locator('.cc-notes__text', { hasText: LONG_NOTE })
  const lines = await note.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el.firstChild!)
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
  })
  expect(lines).toBeGreaterThan(1)
})

test('T10.09 long note stays inside its card at 1280 px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page)
  await setNote(page, LONG_NOTE)
  const note = globex(page).locator('.cc-notes__text', { hasText: LONG_NOTE })
  const noteBox = (await note.boundingBox())!
  const cardBox = (await globex(page).boundingBox())!
  expect(noteBox.x + noteBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
  expect(await noReflowOverflow(page)).toBe(1280)
})

for (const width of [360, 1280]) {
  test(`T10.09 long receipt and bubble wrap inside the log (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    const receiptWord = `N${'a'.repeat(79)}`
    const reply = JSON.stringify({ reply: 'Filed it.', add: [{ client: 'Globex', text: receiptWord }], newClients: [] })
    const composer = page.getByRole('textbox', { name: 'Message' })
    const panel = page.getByRole('region', { name: 'Assistant' })
    await composer.fill(`Globex #reply:${reply}`)
    await composer.press('Enter')
    await expect(panel.getByText('Filed under Globex:')).toBeVisible()
    await expect(composer).toBeEnabled()
    const bubbleWord = 'b'.repeat(800)
    await composer.fill(`${bubbleWord} #reply:${JSON.stringify({ reply: 'ok', add: [], newClients: [] })}`)
    await composer.press('Enter')
    await expect(panel.getByText('ok', { exact: true })).toBeVisible()
    const log = panel.locator('.cc-chat__log, [role="log"]').first()
    const sizes = await log.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(sizes.scroll).toBe(sizes.client)
    const logBox = (await log.boundingBox())!
    for (const sel of ['.cc-msg__filed', '.cc-msg--you .cc-msg__bubble']) {
      const box = (await panel.locator(sel).last().boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(logBox.x + logBox.width)
    }
    expect(await noReflowOverflow(page)).toBe(width)
  })
}

test('T10.09 code block still scrolls inside its region', async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort())
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${run.url}/__ds`)
  const bubble = page.locator('#ds-chatpanel .cc-msg__bubble[tabindex="0"]').first()
  await bubble.scrollIntoViewIfNeeded()
  const m = await bubble.evaluate((el) => {
    const pre = el.querySelector('pre')!
    return { overflowX: getComputedStyle(el).overflowX, scroll: el.scrollWidth, client: el.clientWidth, preWrap: getComputedStyle(pre).whiteSpace, preOverflowWrap: getComputedStyle(pre).overflowWrap }
  })
  expect(m.overflowX).toBe('auto')
  expect(m.scroll).toBeGreaterThan(m.client)
  expect(m.preWrap).toBe('pre')
  expect(m.preOverflowWrap).toBe('normal')
})
