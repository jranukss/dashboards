import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { tempFolder } from '../fixtures/sandbox.ts'

// The Waiting for you and Claude is working on panels of Home (T09.02) on the `default` store, with the stub standing in for `claude`
// (ADR-011) and the opener log for the OS (R-Q-3). t-waiting is a desktop question, t-needs-input a background one, t-working is In
// progress with a followed session (fx-working), and t-old-stopped waits in the archived Old Site.
test.use({ viewport: { width: 1280, height: 900 } })

const EPITAXY = 'claude://claude.ai/epitaxy/local_8e2d6b14-5c7a-4f90-b3e8-1a4c9f6d7e25'
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const waitingPanel = (page: Page) => page.getByRole('region', { name: 'Waiting for you' })
const workingPanel = (page: Page) => page.getByRole('region', { name: 'Claude is working on' })
/** The dots on screen that are animating right now. */
const moving = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.cc-live')].flatMap((dot) => dot.getAnimations()).filter((a) => a.playState === 'running').length)

async function serve(env: Record<string, string> = {}) {
  test.setTimeout(120_000)
  run = await startFixtureServer('default', undefined, env)
}

/** What Claude would do next in a fixture session, like `npm run fixture:sim` (with this run's own Claude folders). */
function sim(id: string, kind: 'work' | 'finish') {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-home-env-'))
  try {
    const envFile = path.join(dir, 'env.json')
    writeFileSync(envFile, JSON.stringify({ claudeHome: /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim() }))
    const out = spawnSync(process.execPath, ['tests/fixtures/sim.mjs', id, kind], { env: { ...process.env, CC_FIXTURE_ENV: envFile }, encoding: 'utf8' })
    expect(out.status, out.stderr).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const titles = (panel: Locator) => panel.getByRole('heading', { level: 3 }).allTextContents()

test('T09.02 Waiting for you lists both, oldest first, and its count is the header and the Waiting tile (AC 1, 4)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/`)
  const panel = waitingPanel(page)
  await expect(panel.getByRole('heading', { level: 3 })).toHaveCount(2)
  expect(await titles(panel)).toEqual(['Pick a date library', 'Choose a retry policy'])
  await expect(panel.locator('.cc-panel__aside')).toHaveText('2 waiting')
  await expect(page.getByText('Claude is waiting for you in 2 sessions')).toBeVisible()
  await expect(page.locator('.cc-stat', { hasText: 'Waiting for you, 2' })).toBeVisible()
  // Each item has its project, its time and one Respond; Old Site (archived) has none.
  const first = panel.getByRole('listitem').first()
  await expect(first).toContainText('Playground')
  await expect(first.locator('.cc-attn__asked')).toHaveText(/^Asked (just now|\d+ min ago)$/)
  await expect(panel.getByRole('button', { name: /^Respond to / })).toHaveCount(2)
  await expect(panel).not.toContainText('Migrate the old gallery')
  await expect(panel).not.toContainText('Old Site')
})

test('T09.02 desktop Respond opens the epitaxy link and starts no process; a v1 background item opens the drawer at its Respond (AC 2; T18.01)', async ({ page }) => {
  const argsLog = path.join(tempFolder('cc-home-'), 'args.log')
  writeFileSync(argsLog, '')
  await serve({ CC_CLAUDE_ARGS_LOG: argsLog })
  await page.goto(`${run.url}/`)
  const panel = waitingPanel(page)
  await panel.getByRole('button', { name: 'Respond to Pick a date library' }).click()
  await expect
    .poll(() => (existsSync(run.openerLog()) ? readFileSync(run.openerLog(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { target: string }) : []))
    .toEqual([expect.objectContaining({ target: EPITAXY })])
  expect(readFileSync(argsLog, 'utf8')).toBe('')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Respond to Choose a retry policy' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Respond' })).toBeFocused()
})

test('T09.02 a title opens the drawer, and /#waiting scrolls to the panel and focuses it', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/#waiting`)
  await expect(waitingPanel(page)).toBeFocused()
  await waitingPanel(page).getByRole('button', { name: 'Choose a retry policy', exact: true }).click()
  await expect(page.getByRole('dialog', { name: /Choose a retry policy/ })).toBeVisible()
})

test('T09.02 Show all reveals the whole 2,000-character question (AC 3)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/`)
  const item = waitingPanel(page).getByRole('listitem').filter({ hasText: 'Pick a date library' })
  const question = item.locator('.cc-attn__q')
  expect(await question.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await item.getByRole('button', { name: 'Show all' }).click()
  await expect(item.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
  expect(await question.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  expect((await question.textContent())!.length).toBeGreaterThanOrEqual(2000)
  await item.getByRole('button', { name: 'Show less' }).click()
  await expect(item.getByRole('button', { name: 'Show all' })).toHaveAttribute('aria-expanded', 'false')
  // A short question has no Show all.
  await expect(waitingPanel(page).getByRole('listitem').filter({ hasText: 'Choose a retry policy' }).getByRole('button', { name: 'Show all' })).toHaveCount(0)
})

test('T09.02 Claude is working on lists the live session and leaves within one poll once the task is In review (AC 5)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/`)
  const panel = workingPanel(page)
  const row = panel.getByRole('link', { name: /^Wire calendar refresh, Playground · running / })
  await expect(row).toBeVisible({ timeout: 30_000 })
  await expect(row).toHaveText(/Wire calendar refresh\s*Playground · running (now|\d+ (min|h))/)
  await expect(panel.locator('.cc-panel__aside')).toHaveText('1 session')
  await expect(panel).not.toContainText('Help Steven')
  await row.click()
  await expect(page.getByRole('dialog', { name: /Wire calendar refresh/ })).toBeVisible()
  await page.keyboard.press('Escape')
  sim('fx-working', 'finish')
  await expect(row).toHaveCount(0, { timeout: 6_000 })
  await expect(panel).toContainText("Claude isn't working on anything right now.")
})

test('T09.02 a question that has waited 30 minutes moves nothing on Home (AC 6, negative; Q-048)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/`)
  await expect(waitingPanel(page).getByRole('heading', { level: 3 })).toHaveCount(2)
  await expect(workingPanel(page).getByRole('link')).toHaveCount(1, { timeout: 30_000 })
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.cc-live--pulse')).toHaveCount(0)
    expect(await moving(page)).toBe(0)
    await page.waitForTimeout(1000)
  }
})

test('T09.02 Show N more by keyboard puts focus on the first row it reveals, not on the page (QA09.02-01)', async ({ page }) => {
  test.setTimeout(120_000)
  run = await startFixtureServer('big')
  await page.goto(`${run.url}/`)
  const panel = waitingPanel(page)
  const more = panel.getByRole('button', { name: /^Show \d+ more$/ })
  await expect(more).toBeVisible()
  const before = await panel.getByRole('heading', { level: 3 }).count()
  expect(before).toBe(5)
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(more).toHaveCount(0)
  expect(await panel.getByRole('heading', { level: 3 }).count()).toBeGreaterThan(before)
  const sixth = panel.getByRole('heading', { level: 3 }).nth(5).getByRole('button')
  await expect(sixth).toBeFocused()
})
