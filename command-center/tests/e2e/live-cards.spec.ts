import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { realPageAxe } from './axe.ts'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

// Live lines and dots on the Playground board of the `default` fixture store (T07.08). One server for the file, tests in order:
// Claude's v1 sessions (fx-working, fx-needs-input) are followed by the server (fx-asked is an app session since T18.03, with no live dot), and each test moves fx-working on.
const CACHE = '/src/data/cache.ts'
let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''

test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1280, height: 900 } })

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = `${run.url}/projects/p-playground`
  // The follower reads the sessions at start: wait until a tab that connects is told about all three, so no test opens the board before that.
  await expect.poll(async () => (await liveOnConnect()).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(2)
})

test.afterAll(async () => {
  await run.stop().catch(() => {})
})

/** The `live` messages a new tab is sent right after it connects (the first second of the stream). */
async function liveOnConnect(): Promise<string[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 700)
  let text = ''
  try {
    const res = await fetch(`${run.url}/api/events`, { headers: { origin: run.url }, signal: controller.signal })
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) text += Buffer.from(chunk).toString('utf8')
  } catch {
    // aborted: the stream is open until we stop reading
  }
  clearTimeout(timer)
  return text.split('\n\n').filter((block) => block.startsWith('event: live'))
}

/** What Claude would do next in a fixture session, like `npm run fixture:sim` (with this run's own Claude folders). */
function sim(id: string, kind: 'work' | 'needs-input') {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-live-env-'))
  try {
    const envFile = path.join(dir, 'env.json')
    writeFileSync(envFile, JSON.stringify({ claudeHome: /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1].trim() }))
    const out = spawnSync(process.execPath, ['tests/fixtures/sim.mjs', id, kind], { env: { ...process.env, CC_FIXTURE_ENV: envFile }, encoding: 'utf8' })
    expect(out.status, out.stderr).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const card = (where: Locator, title: string) => where.locator('.cc-task', { hasText: title })
/** The dots on screen that are animating right now. */
const moving = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.cc-live')].flatMap((dot) => dot.getAnimations()).filter((a) => a.playState === 'running').length)

async function open(page: Page) {
  await page.goto(url)
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
}

test('T07.08 waiting cards open steady, with "Asked N min ago" and the question without the marker (AC 1, 5)', async ({ page }) => {
  await open(page)
  const waiting = lane(page, /^Waiting/)
  const asked = card(waiting, 'Choose a retry policy')
  await expect(asked.locator('.cc-task__live')).toHaveText(/^Asked (just now|\d+ min ago)$/)
  await expect(asked.locator('.cc-task__question')).toHaveText(/^The retry policy is not written down anywhere\..*or stop at the first failure\?$/s)
  await expect(page.locator('.cc-task__question', { hasText: 'NEEDS INPUT' })).toHaveCount(0)
  await expect(waiting.locator('.cc-live--waiting')).toHaveCount(1)
  await page.waitForTimeout(500)
  await expect(page.locator('.cc-live--pulse')).toHaveCount(0)
  expect(await moving(page)).toBe(0)
})

test('T07.08 a question that arrives while the board is open pulses 3 times within 5 s, then stays steady (AC 2)', async ({ page }) => {
  await open(page)
  const working = card(lane(page, /^In progress/), 'Wire calendar refresh')
  await expect(working.locator('.cc-task__live')).toHaveText(/^.+ · (now|\d+ (min|h))$/)
  sim('fx-working', 'needs-input')
  const asked = card(lane(page, /^Waiting/), 'Wire calendar refresh')
  const dot = asked.locator('.cc-live--waiting')
  await expect(dot).toHaveClass(/cc-live--pulse/, { timeout: 15_000 })
  const timing = await dot.evaluate((el) => el.getAnimations().map((a) => ({ name: (a as CSSAnimation).animationName, ...a.effect!.getComputedTiming() })))
  expect(timing).toMatchObject([{ name: 'cc-pulse', iterations: 3, duration: 1600 }])
  await expect(dot).not.toHaveClass(/cc-live--pulse/, { timeout: 8_000 })
  expect(await moving(page)).toBe(0)
  await expect(asked.locator('.cc-task__live')).toHaveText(/^Asked (just now|\d+ min ago)$/)
})

test('T07.08 an answered question leaves no waiting dot for it within one poll (AC 4)', async ({ page }) => {
  await open(page)
  const waiting = lane(page, /^Waiting/)
  await expect(card(waiting, 'Wire calendar refresh').locator('.cc-live--waiting')).toBeVisible()
  sim('fx-working', 'work')
  // One poll is 3 s; the board follows the store, and the dot follows the card.
  await expect(card(waiting, 'Wire calendar refresh')).toHaveCount(0, { timeout: 6_000 })
  await expect(waiting.locator('.cc-live--waiting')).toHaveCount(1)
  await expect(card(lane(page, /^In progress/), 'Wire calendar refresh').locator('.cc-live--progress')).toBeVisible()
})

test('T07.08 with reduced motion no dot animates, even for a question that arrives (AC 3)', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  try {
    await open(page)
    await expect(card(lane(page, /^In progress/), 'Wire calendar refresh').locator('.cc-live--progress')).toBeVisible()
    sim('fx-working', 'needs-input')
    const dot = card(lane(page, /^Waiting/), 'Wire calendar refresh').locator('.cc-live--waiting')
    await expect(dot).toBeVisible({ timeout: 15_000 })
    for (let i = 0; i < 6; i++) {
      expect(await moving(page)).toBe(0)
      await page.waitForTimeout(250)
    }
  } finally {
    await context.close()
  }
})

test('T07.08 an unchanged working session shows its line after reload, steady, and a tab already open hears nothing new (AC 6)', async ({ page, context }) => {
  sim('fx-working', 'work')
  await open(page)
  const working = card(lane(page, /^In progress/), 'Wire calendar refresh')
  await expect(working.locator('.cc-task__live')).toHaveText(/^.+ · (now|\d+ (min|h))$/)
  // Let a poll or two pass with no sim step, then count what the first tab hears while the second one loads.
  await page.waitForTimeout(4_000)
  await page.evaluate(async ([cacheModule]) => {
    const { cache } = await import(/* @vite-ignore */ cacheModule)
    const heard: unknown[] = []
    ;(window as unknown as { heard: unknown[] }).heard = heard
    cache.onLive((message: unknown) => void heard.push(message))
  }, [CACHE])

  const second = await context.newPage()
  await second.goto(url)
  const line = card(lane(second, /^In progress/), 'Wire calendar refresh').locator('.cc-task__live')
  await expect(line).toHaveText(/^.+ · (now|\d+ (min|h))$/, { timeout: 1_500 })
  await expect(card(lane(second, /^In progress/), 'Wire calendar refresh').locator('.cc-live--progress')).not.toHaveClass(/cc-live--pulse/)
  expect(await moving(second)).toBe(0)
  await second.reload()
  await expect(line).toHaveText(/^.+ · (now|\d+ (min|h))$/, { timeout: 1_500 })
  expect(await moving(second)).toBe(0)

  expect(await page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toEqual([])
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T07.08 a11y: the board with live lines and questions in ${colorScheme} has no axe violations`, async ({ page }) => {
    await readyForAxe(page, colorScheme, () => open(page))
    await expect(page.locator('.cc-task__live')).toHaveCount(2)
    await page.screenshot({ path: `test-results/shots/T07.08-board-live-${colorScheme}.png`, fullPage: true })
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}
