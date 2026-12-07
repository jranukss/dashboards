import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { realPageAxe } from './axe.ts'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// The drag-and-drop suite (hard requirement). It runs against the `default` fixture store: Playground has
// Pending: onboarding, login copy, quarterly onboarding check, staging certificate; In progress: Wire calendar refresh;
// Waiting: 2; In review: Tidy the README, Update the contributor guide, Check the footer links; Done: 1 recent, 1 older.
// Every test starts its own server, because a drop writes to the store.
const RECONCILE = "Reconcile the quarterly onboarding checklist with the support handbook, the staging runbook and the vendor access list before the next release review..............................."
const CANNOT_SAVE = "Can't save: Command Center's server isn't reachable."
// The T06.02 tests aim at points measured once, before the drag. A 1100 px window fits the whole page (900 px did until
// T07.04 gave every card a Start in Claude button), so the page cannot autoscroll under them (T06.08 adds that, and tests it with windows of its own).
test.use({ viewport: { width: 1280, height: 1100 } })
/** The scrolling window of the T06.08 tests: Pending ends below it. It was 420 px before the cards got a button row (T07.04). */
const TALL = 630
/** The window of the band-depth tests: the card picked up sits well clear of the bottom band. It was 600 px before T07.04. */
const BAND_WINDOW = 760
let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = `${run.url}/projects/p-playground`
})

test.afterEach(async () => {
  await run.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const titles = (where: Locator) => where.locator('.cc-task__titletext').allTextContents()
const card = (where: Locator, title: string) => where.locator('.cc-task', { hasText: title })
const grip = (page: Page, title: string) => page.getByRole('button', { name: `Move ${title}` })
const liveRegion = (page: Page) => page.locator('[id^="DndLiveRegion"]')

async function open(page: Page) {
  await page.goto(url)
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
}

async function centre(target: Locator) {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }
}

/** Presses the middle of `source`, moves past the 5 px threshold, then slowly to `at` of `target`, and lets go when `release` is true. */
async function dragTo(page: Page, source: Locator, target: Locator, at: 'top' | 'bottom' | 'below' | 'middle', release = true) {
  const from = await centre(source)
  const { box } = await centre(target)
  const to = { x: box.x + box.width / 2, y: at === 'top' ? box.y + 6 : at === 'bottom' ? box.y + box.height - 6 : at === 'below' ? box.y + box.height + 90 : box.y + box.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 30 })
  if (release) await page.mouse.up()
}

/**
 * The first arrow after a pick-up. dnd-kit's keyboard sensor starts listening a moment after the pick-up is announced,
 * so a key pressed at once can be lost; press it again until the card has moved. A person cannot press that fast.
 */
async function firstMove(page: Page, key: string) {
  const live = liveRegion(page)
  await expect(async () => {
    if (/^Picked up/.test((await live.textContent()) ?? '')) await page.keyboard.press(key)
    await expect(live).toHaveText(/^Moved to/, { timeout: 500 })
  }).toPass({ timeout: 10_000 })
}

const storeTasks = async () => new Map((await run.state()).tasks.map((t) => [t.id, t] as const))
const orders = (tasks: Map<string, Task>) => Object.fromEntries([...tasks].map(([id, t]) => [id, `${t.status}:${t.order}`]))

test('T06.02 @drag reorder with the mouse persists', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const before = orders(await storeTasks())
  expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])

  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top', false)
  // Lifted: the overlay copy, the highlighted lane and a dimmed placeholder holding the slot.
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
  await expect(page.locator('.cc-lane--target')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/shots/T06.02-dragging.png' })
  await page.mouse.up()

  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  // A reorder inside one lane shows no "Moved" toast.
  await expect(page.getByText(/^Moved “/)).toHaveCount(0)
  await expect.poll(async () => (await storeTasks()).get('t-login-copy')!.order).toBeLessThan(1024)
  const after = orders(await storeTasks())
  // Only the moved task's own order changed.
  expect(Object.keys(after).filter((id) => after[id] !== before[id])).toEqual(['t-login-copy'])

  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await titles(lane(page, /^Pending/))).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
})

test('T06.02 @drag reorder down and to the bottom of a lane', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  await dragTo(page, card(pending, 'Write onboarding checklist'), card(pending, 'Renew the staging certificate'), 'bottom')
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', RECONCILE, 'Renew the staging certificate', 'Write onboarding checklist'])
  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await titles(lane(page, /^Pending/))).toEqual(['Fix login copy', RECONCILE, 'Renew the staging certificate', 'Write onboarding checklist'])
})

test('T06.02 @drag cross-lane between two cards', async ({ page }) => {
  await open(page)
  const review = lane(page, /^In review/)
  const before = orders(await storeTasks())
  await dragTo(page, card(lane(page, /^Pending/), 'Renew the staging certificate'), card(review, 'Update the contributor guide'), 'top')
  await expect.poll(() => titles(review)).toEqual(['Tidy the README', 'Renew the staging certificate', 'Update the contributor guide', 'Check the footer links'])
  await expect(page.getByText('Moved “Renew the staging certificate” to In review')).toBeVisible()
  await expect(lane(page, /^Pending/)).toHaveAccessibleName('Pending, 3 tasks')
  const tasks = await storeTasks()
  const moved = tasks.get('t-overdue')!
  expect(moved.status).toBe('review')
  expect(moved.order).toBeGreaterThan(tasks.get('t-review-1')!.order)
  expect(moved.order).toBeLessThan(tasks.get('t-review-2')!.order)
  const after = orders(tasks)
  expect(Object.keys(after).filter((id) => after[id] !== before[id])).toEqual(['t-overdue'])
  await page.reload()
  await expect(card(lane(page, /^In review/), 'Renew the staging certificate')).toBeVisible()
  expect(await titles(lane(page, /^In review/))).toEqual(['Tidy the README', 'Renew the staging certificate', 'Update the contributor guide', 'Check the footer links'])
})

test('T06.02 @drag cross-lane to the top, the bottom and into an empty lane', async ({ page }) => {
  await open(page)
  const review = lane(page, /^In review/)
  await dragTo(page, card(lane(page, /^Pending/), 'Fix login copy'), card(review, 'Tidy the README'), 'top')
  await expect.poll(() => titles(review)).toEqual(['Fix login copy', 'Tidy the README', 'Update the contributor guide', 'Check the footer links'])
  await dragTo(page, card(lane(page, /^Pending/), 'Write onboarding checklist'), card(review, 'Check the footer links'), 'below')
  await expect.poll(() => titles(review)).toEqual(['Fix login copy', 'Tidy the README', 'Update the contributor guide', 'Check the footer links', 'Write onboarding checklist'])
  // Waiting is not empty, so empty a lane first: move In progress's only card away, then drop another into it.
  const progress = lane(page, /^In progress/)
  await dragTo(page, card(progress, 'Wire calendar refresh'), card(review, 'Tidy the README'), 'top')
  await expect(progress).toHaveAccessibleName('In progress, 0 tasks')
  await dragTo(page, card(lane(page, /^Pending/), 'Renew the staging certificate'), progress, 'middle')
  await expect.poll(() => titles(progress)).toEqual(['Renew the staging certificate'])
  await page.reload()
  await expect(card(lane(page, /^In progress/), 'Renew the staging certificate')).toBeVisible()
})

test('T06.02 @drag a card dropped into Done lands above the hidden older tasks', async ({ page }) => {
  // Wide enough to show all five lanes: the pointer cannot drop outside the window.
  await page.setViewportSize({ width: 1700, height: 800 })
  await open(page)
  const done = lane(page, /^Done/)
  await dragTo(page, card(lane(page, /^Pending/), 'Fix login copy'), card(done, 'Draft the release notes'), 'below')
  await expect.poll(() => titles(done)).toEqual(['Draft the release notes', 'Fix login copy'])
  await done.getByRole('button', { name: /^Show older/ }).click()
  expect(await titles(done)).toEqual(['Draft the release notes', 'Fix login copy', 'Set up the shared calendar'])
  await page.reload()
  await lane(page, /^Done/).getByRole('button', { name: /^Show older/ }).click()
  expect(await titles(lane(page, /^Done/))).toEqual(['Draft the release notes', 'Fix login copy', 'Set up the shared calendar'])
})

test('T06.02 @drag keyboard Space Right Right Space announces', async ({ page }) => {
  await open(page)
  const live = liveRegion(page)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText('Picked up Fix login copy. Position 2 of 4 in Pending.')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
  await firstMove(page, 'ArrowRight')
  await expect(live).toHaveText(/^Moved to In progress, position \d of 2\.$/)
  await page.keyboard.press('ArrowRight')
  await expect(live).toHaveText(/^Moved to Waiting for you, position \d of 3\.$/)
  await page.screenshot({ path: 'test-results/shots/T06.02-keyboard.png' })
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Dropped Fix login copy in Waiting for you, position \d of 3\.$/)
  await expect.poll(async () => (await titles(lane(page, /^Waiting for you/))).includes('Fix login copy')).toBe(true)
  await expect(lane(page, /^Pending/)).toHaveAccessibleName('Pending, 3 tasks')
  await expect(grip(page, 'Fix login copy')).toBeFocused()
  expect((await storeTasks()).get('t-login-copy')!.status).toBe('waiting')
})

test('T06.02 @drag keyboard moves within a lane and Escape cancels', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const live = liveRegion(page)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  // dnd-kit's keyboard sensor listens a moment after the pick-up; keys pressed before it would be lost.
  await expect(live).toHaveText(/^Picked up Fix login copy/)
  await firstMove(page, 'ArrowDown')
  await expect(live).toHaveText('Moved to Pending, position 3 of 4.')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(live).toHaveText('Moved to Pending, position 1 of 4.')
  await page.keyboard.press('Space')
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])

  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Picked up Fix login copy/)
  await firstMove(page, 'ArrowRight')
  await page.keyboard.press('Escape')
  await expect(live).toHaveText('Cancelled. Fix login copy is back in Pending.')
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
  expect((await storeTasks()).get('t-login-copy')!.status).toBe('pending')
})

test('T06.02 @drag dropping outside every lane cancels', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const before = orders(await storeTasks())
  await dragTo(page, card(pending, 'Fix login copy'), card(lane(page, /^In review/), 'Tidy the README'), 'top', false)
  await page.mouse.move(2, 2, { steps: 20 })
  await page.mouse.up()
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])
  expect(orders(await storeTasks())).toEqual(before)
})

test('T06.02 @drag click without moving starts no drag and moves nothing', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const before = orders(await storeTasks())
  const at = await centre(card(pending, 'Fix login copy'))
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  // 4 px is under the 5 px threshold.
  await page.mouse.move(at.x + 2, at.y + 2, { steps: 2 })
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.mouse.up()
  expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])
  expect(orders(await storeTasks())).toEqual(before)
})

test('T06.02 @drag drop on In progress starts nothing', async ({ page }) => {
  await open(page)
  const progress = lane(page, /^In progress/)
  await dragTo(page, card(lane(page, /^Pending/), 'Write onboarding checklist'), card(progress, 'Wire calendar refresh'), 'top')
  await expect.poll(() => titles(progress)).toEqual(['Write onboarding checklist', 'Wire calendar refresh'])
  await expect.poll(async () => (await storeTasks()).get('t-onboarding')!.status).toBe('progress')
  const task = (await storeTasks()).get('t-onboarding')!
  expect(task.session).toBeUndefined()
  // The opener log (R-Q-3 fixture) stays empty: no deep link opened, no terminal, no folder.
  const log = /Opener log \(CC_OPENER_LOG\)\s+(.+)/.exec(run.out())![1].trim()
  expect(!existsSync(log) || readFileSync(log, 'utf8').trim() === '').toBe(true)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('T06.02 @drag live update during drag', async ({ page }) => {
  await open(page)
  const progress = lane(page, /^In progress/)
  const review = lane(page, /^In review/)
  await expect(card(progress, 'Wire calendar refresh')).toBeVisible()
  await dragTo(page, card(lane(page, /^Pending/), 'Fix login copy'), card(lane(page, /^Pending/), 'Renew the staging certificate'), 'bottom', false)
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)

  // Claude finishes the linked task while the card is held (fixture:sim, with this run's own Claude folders).
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-drag-env-'))
  try {
    const envFile = path.join(dir, 'env.json')
    writeFileSync(envFile, JSON.stringify({ claudeHome: /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1].trim() }))
    const sim = spawnSync(process.execPath, ['tests/fixtures/sim.mjs', 'fx-working', 'finish'], { env: { ...process.env, CC_FIXTURE_ENV: envFile }, encoding: 'utf8' })
    expect(sim.status, sim.stderr).toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  await expect.poll(async () => (await storeTasks()).get('t-working')!.status, { timeout: 30_000 }).toBe('review')
  // The drag was not interrupted: still lifted, and the lanes keep the arrangement they had at pick-up.
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
  expect(await titles(progress)).toEqual(['Wire calendar refresh'])

  await page.mouse.up()
  await expect.poll(() => titles(review)).toEqual(['Wire calendar refresh', 'Tidy the README', 'Update the contributor guide', 'Check the footer links'])
  await expect.poll(() => titles(lane(page, /^Pending/))).toEqual(['Write onboarding checklist', RECONCILE, 'Renew the staging certificate', 'Fix login copy'])
  await expect(progress).toHaveAccessibleName('In progress, 0 tasks')
})

test('T06.02 @drag fast repeated drags land every card', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const review = lane(page, /^In review/)
  await dragTo(page, card(pending, 'Renew the staging certificate'), card(review, 'Tidy the README'), 'top')
  await dragTo(page, card(pending, RECONCILE), card(review, 'Tidy the README'), 'top')
  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top')
  await expect.poll(() => titles(review)).toEqual(['Renew the staging certificate', RECONCILE, 'Tidy the README', 'Update the contributor guide', 'Check the footer links'])
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist'])
  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await titles(lane(page, /^In review/))).toEqual(['Renew the staging certificate', RECONCILE, 'Tidy the README', 'Update the contributor guide', 'Check the footer links'])
  expect(await titles(lane(page, /^Pending/))).toEqual(['Fix login copy', 'Write onboarding checklist'])
})

test('T06.02 @drag no drag while the server is unreachable, drag again once it is back', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/commands')) requests.push(r.url())
  })
  const port = Number(new URL(run.url).port)
  // A mark on this document: Vite's client reloads the page when the dev server it lost comes back, and the mark is gone then.
  await page.evaluate(() => Object.assign(window, { beforeRestart: true }))
  await run.stop()
  await expect(page.getByRole('alert')).toContainText("Can't reach Command Center's server.", { timeout: 20_000 })
  await expect(grip(page, 'Fix login copy')).toHaveAttribute('title', CANNOT_SAVE)

  // Pointer: the card does not lift and nothing moves.
  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top', false)
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.mouse.up()
  expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])
  // Keyboard: Space on the grip picks nothing up.
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.keyboard.press('Space')
  expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])
  expect(requests).toEqual([])

  run = await startFixtureServer('default', port)
  // The page reloads once the server is back, and the board comes up again from a freshly started dev server: wait for both before the
  // drag, or it starts on a document that is about to be replaced. Slow under load, so these two steps get more time.
  await page.waitForFunction(() => !('beforeRestart' in window), undefined, { timeout: 45_000 })
  await expect(card(pending, 'Fix login copy')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(grip(page, 'Fix login copy')).not.toHaveAttribute('title', CANNOT_SAVE)
  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top')
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
  expect(requests.length).toBe(1)
})


test('T13.07 @drag grip starts no drag while unreachable and is described by the reason', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  const before = await titles(pending)
  const requests: string[] = []
  page.on('request', (r) => r.method() !== 'GET' && r.url().includes('/api/') && requests.push(r.url()))
  await run.stop()
  await expect(page.getByRole('alert')).toContainText("Can't reach Command Center's server.", { timeout: 20_000 })
  await expect(grip(page, 'Fix login copy')).toHaveAccessibleDescription(CANNOT_SAVE)
  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top', false)
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.mouse.up()
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  await page.keyboard.press('Space')
  expect(await titles(pending)).toEqual(before)
  expect(requests).toEqual([])
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T06.02 @drag axe with a card lifted in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await dragTo(page, card(lane(page, /^Pending/), 'Fix login copy'), card(lane(page, /^In review/), 'Tidy the README'), 'top', false)
    await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
    await page.screenshot({ path: `test-results/shots/T06.02-lifted-${colorScheme}.png` })
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
    await page.mouse.up()
  })
}

// T06.08: autoscroll while dragging. Every test here uses the real mouse.
const EDGE_BAND = 64
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const boardScroll = (page: Page) => page.locator('.cc-board').evaluate((el) => el.scrollLeft)

/** True when the page and the board did not move over the next few animation frames. */
const stillFor = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const board = document.querySelector('.cc-board')!
        const read = () => `${window.scrollY},${board.scrollLeft}`
        const first = read()
        let frames = 3
        const next = () => (--frames > 0 ? requestAnimationFrame(next) : resolve(read() === first))
        requestAnimationFrame(next)
      }),
  )

/** Waits until autoscroll has stopped: the page and the board hold still for a few frames, twice in a row. */
async function scrollSettled(page: Page) {
  let calm = 0
  await expect
    .poll(async () => (calm = (await stillFor(page)) ? calm + 1 : 0), { timeout: 5000, message: 'the scrolling stopped' })
    .toBeGreaterThanOrEqual(2)
}

type Slot = { lane: string; position: number; total: number }

/**
 * Waits for the live region to say the held card is at `at`. A miss does not fail here: it is written to the test's
 * annotations and the test's own assertions (order, lane, persisted state) say what went wrong.
 */
async function announced(page: Page, at: Slot, timeout = 5000) {
  const want = `Moved to ${at.lane}, position ${at.position} of ${at.total}.`
  const seen = await expect(liveRegion(page)).toHaveText(want, { timeout }).then(
    () => undefined,
    async () => (await liveRegion(page).textContent()) ?? '',
  )
  if (seen !== undefined) test.info().annotations.push({ type: 'announcement', description: `waited for "${want}", the live region said "${seen}"` })
  return seen === undefined
}

/** Adds tasks to Playground's Pending lane through the command API, as the app does. */
async function addTasks(count: number, prefix = 'Extra task') {
  for (let i = 1; i <= count; i++) {
    const reply = await fetch(`${run.url}/api/commands`, {
      method: 'POST',
      headers: { origin: run.url, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'task.create', payload: { title: `${prefix} ${i}`, projectId: 'p-playground' } }),
    })
    expect(reply.ok).toBe(true)
  }
}

/** Presses the middle of `source`, passes the 5 px threshold and moves on to `to` in `steps`; the button stays down. */
async function pickUp(page: Page, source: Locator, to?: { x: number; y: number }, steps = 25) {
  const from = await centre(source)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
  if (to) await page.mouse.move(to.x, to.y, { steps })
  return from
}

/** A page that scrolls: Pending ends below a 1280 px wide window of TALL px. */
async function openTall(page: Page) {
  await page.setViewportSize({ width: 1280, height: TALL })
  await open(page)
  expect(await lane(page, /^Pending/).evaluate((el) => el.getBoundingClientRect().bottom)).toBeGreaterThan(TALL)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeGreaterThan(150)
  // The lanes start low on the page; scroll until the first cards are in the window.
  await page.evaluate(() => window.scrollTo(0, 250))
  await expect.poll(() => scrollY(page)).toBe(250)
}

/** The card of `where` whose middle is closest to the viewport height `y`, not counting the held card's own slot. */
async function cardAt(where: Locator, y: number) {
  let best: { c: Locator; gap: number } | undefined
  for (const c of await where.locator('.cc-task').filter({ hasNotText: 'Write onboarding checklist' }).all()) {
    const box = (await c.boundingBox())!
    const gap = Math.abs(box.y + box.height / 2 - y)
    if (!best || gap < best.gap) best = { c, gap }
  }
  return best!.c
}

/**
 * Moves the pointer onto the upper part of `target` until the live region announces `at`. dnd-kit lays the cards out
 * again a moment after each move, so the box is read afresh and the move repeated (a few times at most) if the held
 * card is still one slot off.
 */
async function settleOver(page: Page, target: Locator, x: number, at: Slot) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await scrollSettled(page)
    await expectStill(target)
    const box = (await target.boundingBox())!
    await page.mouse.move(x, box.y + 8 + (attempt % 2) * 3, { steps: 8 })
    await scrollSettled(page)
    if (await announced(page, at, 1500)) return
  }
  await announced(page, at, 1500)
}

/**
 * Brings the held card to the upper half of `target`. Cards snap into place as the held one passes, so the pointer
 * first goes over the lower half, then back up to where the card is now (as a person settles a card into a slot).
 */
async function dropAbove(page: Page, target: Locator, x: number, at: Slot) {
  const low = (await target.boundingBox())!
  await page.mouse.move(x, low.y + low.height - 8, { steps: 8 })
  await settleOver(page, target, x, at)
}

/** Waits until the cards have stopped moving: the box of `target` is the same on two reads a frame apart. */
async function expectStill(target: Locator) {
  let last = ''
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await target.boundingBox())
        const same = box === last
        last = box
        return same
      },
      { timeout: 5000, message: 'the cards stopped moving' },
    )
    .toBe(true)
}

/** Holds "Write onboarding checklist" at the bottom edge until the page has scrolled, then parks the pointer mid-window, out of every band. */
async function scrollPageWhileHolding(page: Page) {
  const source = card(lane(page, /^Pending/), 'Write onboarding checklist')
  const x = (await centre(source)).x
  await pickUp(page, source, { x, y: TALL - 20 })
  await expect.poll(() => scrollY(page), { timeout: 1500 }).toBeGreaterThan(150)
  await page.mouse.move(x, TALL / 2, { steps: 8 })
  await scrollSettled(page)
  return x
}

test('T06.08 @drag holding a card at the bottom edge scrolls the page, and back up at the top', async ({ page }) => {
  await openTall(page)
  const source = card(lane(page, /^Pending/), 'Write onboarding checklist')
  const x = (await centre(source)).x
  await pickUp(page, source, { x, y: TALL - 20 })
  await expect.poll(() => scrollY(page), { timeout: 1500 }).toBeGreaterThan(300)
  const down = await scrollY(page)
  await page.mouse.move(x, 20, { steps: 10 })
  await expect.poll(() => scrollY(page), { timeout: 1500 }).toBeLessThan(down - 100)
  await page.mouse.up()
})

test('T06.08 @drag drop after the page scrolled lands between the two chosen cards and persists', async ({ page }) => {
  await openTall(page)
  const pending = lane(page, /^Pending/)
  const before = await titles(pending)
  const x = await scrollPageWhileHolding(page)
  // The card under the pointer now was below the fold at pick-up.
  const at = await cardAt(pending, TALL / 2)
  const target = (await at.locator('.cc-task__titletext').textContent())!
  const want = before.filter((t) => t !== 'Write onboarding checklist')
  want.splice(want.indexOf(target), 0, 'Write onboarding checklist')
  await dropAbove(page, card(pending, target), x, { lane: 'Pending', position: want.indexOf('Write onboarding checklist') + 1, total: want.length })
  await page.mouse.up()
  await expect.poll(() => titles(pending)).toEqual(want)
  await expect.poll(async () => (await storeTasks()).get('t-onboarding')!.order).toBeGreaterThan(1024)
  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await titles(lane(page, /^Pending/))).toEqual(want)
})

test('T06.08 @drag cross-lane drop after scrolling lands under the pointer', async ({ page }) => {
  await openTall(page)
  const review = lane(page, /^In review/)
  await scrollPageWhileHolding(page)
  // A card of In review that is on screen now, away from the bands.
  let under: Locator | undefined
  for (const c of await review.locator('.cc-task').all()) {
    const b = (await c.boundingBox())!
    if (b.y > EDGE_BAND + 10 && b.y + b.height < TALL - EDGE_BAND - 10) under = c
  }
  expect(under, 'a card of In review is on screen').toBeDefined()
  const target = (await under!.locator('.cc-task__titletext').textContent())!
  const b = (await under!.boundingBox())!
  const want = await titles(review)
  want.splice(want.indexOf(target), 0, 'Write onboarding checklist')
  // The lane may sit at the right edge of the window: aim at the part of the card that is well inside it.
  await page.mouse.move(b.x + 24, b.y + b.height - 8, { steps: 20 })
  await dropAbove(page, card(review, target), b.x + 24, { lane: 'In review', position: want.indexOf('Write onboarding checklist') + 1, total: want.length })
  await page.mouse.up()
  await expect.poll(() => titles(review)).toEqual(want)
  expect((await storeTasks()).get('t-onboarding')!.status).toBe('review')
  await page.reload()
  await expect(card(lane(page, /^In review/), 'Write onboarding checklist')).toBeVisible()
  expect(await titles(lane(page, /^In review/))).toEqual(want)
})

test('T06.08 @drag a tall card hanging below the window: no scroll at pick-up, drop one slot over lands', async ({ page }) => {
  await open(page)
  const pending = lane(page, /^Pending/)
  // The long title makes a card of three lines. The window ends part-way down it, with the pick-up point well clear of the bottom band.
  const probe = (await card(pending, RECONCILE).boundingBox())!
  await page.setViewportSize({ width: 1280, height: Math.round(probe.y + probe.height - 20) })
  const box = (await card(pending, RECONCILE).boundingBox())!
  const height = await page.evaluate(() => window.innerHeight)
  expect(box.y + box.height).toBeGreaterThan(height)
  const grab = { x: box.x + box.width / 2, y: box.y + 10 }
  expect(grab.y).toBeLessThan(height - EDGE_BAND - 4)
  const above = (await card(pending, 'Fix login copy').boundingBox())!

  await page.mouse.move(grab.x, grab.y)
  await page.mouse.down()
  await page.mouse.move(grab.x, grab.y + 8, { steps: 4 })
  await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
  await page.waitForTimeout(700)
  expect(await scrollY(page)).toBe(0)
  await page.mouse.move(grab.x, above.y + 6, { steps: 25 })
  await page.waitForTimeout(150)
  expect(await scrollY(page)).toBe(0)
  await announced(page, { lane: 'Pending', position: 2, total: 4 })
  await page.mouse.up()
  const want = ['Write onboarding checklist', RECONCILE, 'Fix login copy', 'Renew the staging certificate']
  await expect.poll(() => titles(pending)).toEqual(want)
  expect(await scrollY(page)).toBe(0)
  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Fix login copy')).toBeVisible()
  expect(await titles(lane(page, /^Pending/))).toEqual(want)
})

test('T06.08 @drag only the document and the sideways board scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 420 })
  await open(page)
  await page.evaluate(() => window.scrollTo(0, 250))
  const scrolls = () =>
    page.evaluate(() => [...document.querySelectorAll('.cc-board *')].flatMap((el) => [el.scrollTop, el.scrollLeft]))
  const before = await scrolls()
  const board = (await page.locator('.cc-board').boundingBox())!
  const source = card(lane(page, /^Pending/), 'Write onboarding checklist')
  const x = (await centre(source)).x
  await pickUp(page, source, { x: board.x + board.width - 20, y: 250 })
  await expect.poll(() => boardScroll(page), { timeout: 1500 }).toBeGreaterThan(0)
  await page.mouse.move(x, 420 - 20, { steps: 10 })
  await expect.poll(() => scrollY(page), { timeout: 1500 }).toBeGreaterThan(250)
  await page.mouse.move(x, 20, { steps: 10 })
  await page.waitForTimeout(500)
  // Nothing inside the board (a lane, a card) scrolled, and the board itself only moved sideways.
  const after = await scrolls()
  expect(after).toEqual(before)
  expect(await page.locator('.cc-board').evaluate((el) => el.scrollTop)).toBe(0)
  await page.mouse.up()
})

/** The slow drop of BUG-042: "Renew the staging certificate" onto the upper part of "Update the contributor guide". */
async function slowDropOnReview(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 })
  await open(page)
  const board = page.locator('.cc-board')
  await board.evaluate((el) => el.scrollTo({ left: 0 }))
  const review = lane(page, /^In review/)
  const box = (await card(review, 'Update the contributor guide').boundingBox())!
  const edge = (await board.boundingBox())!
  // A point of the target at least 96 px inside the board's right edge.
  const x = Math.min(box.x + box.width / 2, edge.x + edge.width - 96)
  expect(x, 'the card has a point 96 px inside the board edge').toBeGreaterThan(box.x + 4)
  const want = ['Tidy the README', 'Renew the staging certificate', 'Update the contributor guide', 'Check the footer links']
  await pickUp(page, card(lane(page, /^Pending/), 'Renew the staging certificate'), { x, y: box.y + 8 }, 30)
  await settleOver(page, card(review, 'Update the contributor guide'), x, { lane: 'In review', position: want.indexOf('Renew the staging certificate') + 1, total: want.length })
  await page.waitForTimeout(150)
  expect(await boardScroll(page)).toBe(0)
  await page.mouse.up()
  await expect.poll(() => titles(review)).toEqual(want)
  await expect(liveRegion(page)).toHaveText(/^Dropped Renew the staging certificate in In review/)
  expect(await boardScroll(page)).toBe(0)
  expect((await storeTasks()).get('t-overdue')!.status).toBe('review')
  await page.reload()
  await expect(card(lane(page, /^In review/), 'Renew the staging certificate')).toBeVisible()
  expect(await titles(lane(page, /^In review/))).toEqual(want)
}

test('T06.08 @drag BUG-042 slow drop on In review at 1400x900 lands in In review, board stays scrolled left', async ({ page }) => {
  await slowDropOnReview(page, 1400)
})

test('T06.08 @drag BUG-042 same drop at 1280x900', async ({ page }) => {
  await slowDropOnReview(page, 1280)
})

test('T06.08 @drag BUG-042 same drop at 1800x900, nothing scrolls', async ({ page }) => {
  await slowDropOnReview(page, 1800)
  expect(await page.locator('.cc-board').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test('T06.08 @drag BUG-042 holding at the right edge still scrolls the board sideways', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await open(page)
  const board = page.locator('.cc-board')
  const edge = (await board.boundingBox())!
  expect(await board.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(20)
  const source = card(lane(page, /^Pending/), 'Fix login copy')
  const at = { x: edge.x + edge.width - 20, y: (await centre(source)).y }
  await pickUp(page, source, at)
  await expect.poll(() => boardScroll(page), { timeout: 1500 }).toBeGreaterThan(0)
  // At the end of the board nothing moves any more: the lane under the pointer is the one the drop lands in.
  await expect.poll(async () => {
    const was = await boardScroll(page)
    await page.waitForTimeout(250)
    return (await boardScroll(page)) === was
  }).toBe(true)
  const name = await page.evaluate(([x, y]) => document.elementsFromPoint(x!, y!).find((el) => el.matches('section.cc-lane'))?.getAttribute('aria-label') ?? '', [at.x, at.y])
  expect(name).toMatch(/^(In review|Done)/)
  await page.mouse.up()
  const holder: string[] = []
  for (const l of await page.locator('section.cc-lane').all()) if ((await titles(l)).includes('Fix login copy')) holder.push((await l.getAttribute('aria-label'))!.split(',')[0]!)
  expect(holder).toEqual([name.split(',')[0]])
})

test('T06.08 @drag BUG-042 slow drop near the bottom of the window does not scroll the page', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await addTasks(5)
  await open(page)
  const pending = lane(page, /^Pending/)
  await expect(card(pending, 'Extra task 5')).toBeVisible()
  // The cards are further apart than the 60 px this test looks in (they have a button row since T07.04): the window ends 130 px below the centre of the fourth.
  const fourth = (await pending.locator('.cc-task').nth(3).boundingBox())!
  const height = Math.round(fourth.y + fourth.height / 2 + 130)
  await page.setViewportSize({ width: 1400, height })
  // A card whose centre is 100 to 160 px above the bottom of the window.
  let target: Locator | undefined
  for (const c of await pending.locator('.cc-task').all()) {
    const b = (await c.boundingBox())!
    const mid = b.y + b.height / 2
    if (mid >= height - 160 && mid <= height - 100) target = c
  }
  expect(target, 'a card sits 100 to 160 px above the bottom edge').toBeDefined()
  const name = (await target!.locator('.cc-task__titletext').textContent())!
  const b = (await target!.boundingBox())!
  const y0 = await scrollY(page)
  // The release point is 8 px below the target's centre (T06.11 ruling, 2026-11-08): by the centre rule (R-TASK-5a) the card then lands right below it.
  // It stays in what dnd-kit's default band (the bottom 20 percent of the window) would have scrolled, and out of the 64 px band the board uses.
  const release = b.y + b.height / 2 + 8
  expect(release).toBeGreaterThanOrEqual(900 * 0.8)
  expect(release).toBeLessThan(900 - EDGE_BAND)
  const slot = (await titles(pending)).indexOf(name)
  const want = (await titles(pending)).filter((t) => t !== 'Write onboarding checklist')
  want.splice(slot, 0, 'Write onboarding checklist')
  await pickUp(page, card(pending, 'Write onboarding checklist'), { x: b.x + b.width / 2, y: release }, 40)
  await page.waitForTimeout(150)
  expect(await scrollY(page)).toBe(y0)
  await announced(page, { lane: 'Pending', position: slot + 1, total: want.length })
  await page.mouse.up()
  await expect.poll(() => titles(pending)).toEqual(want)
  expect(await scrollY(page)).toBe(y0)
  await page.reload()
  await expect(card(lane(page, /^Pending/), 'Extra task 5')).toBeVisible()
  expect(await titles(lane(page, /^Pending/))).toEqual(want)
})

for (const width of [360, 1280, 1400, 1800]) {
  test(`T06.08 @drag no autoscroll band is deeper than ${EDGE_BAND} px at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: BAND_WINDOW })
    await addTasks(6)
    await open(page)
    const board = page.locator('.cc-board')
    const edge = (await board.boundingBox())!
    const inset = 80
    const source = card(lane(page, /^Pending/), 'Fix login copy')

    // 80 px from the bottom and the right edge: nothing scrolls.
    await pickUp(page, source, { x: edge.x + edge.width - inset, y: BAND_WINDOW - inset })
    await page.waitForTimeout(800)
    expect(await scrollY(page), 'bottom').toBe(0)
    expect(await boardScroll(page), 'right').toBe(0)
    await page.mouse.up()

    // 80 px from the top and the left edge, once everything is scrolled the other way.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await board.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
    const top = await scrollY(page)
    const left = await boardScroll(page)
    expect(top).toBeGreaterThan(0)
    const held = card(lane(page, /^Pending/), 'Extra task 6')
    const from = await centre(held)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
    await page.mouse.move(edge.x + inset, inset, { steps: 10 })
    await page.waitForTimeout(800)
    expect(await scrollY(page), 'top').toBe(top)
    expect(await boardScroll(page), 'left').toBe(left)
    await page.mouse.up()
  })
}

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 800 } })

  /** Touch events as a finger makes them (Playwright's touchscreen can only tap). */
  async function finger(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, holdMs: number, steps: number, stepMs: number) {
    const cdp = await page.context().newCDPSession(page)
    const point = (p: { x: number; y: number }) => ({ touchPoints: [{ x: Math.round(p.x), y: Math.round(p.y) }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(from) })
    await page.waitForTimeout(holdMs)
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }) })
      await page.waitForTimeout(stepMs)
    }
    return async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await cdp.detach()
    }
  }

  test('T06.02 @drag touch hold vs swipe', async ({ page }) => {
    await open(page)
    const pending = lane(page, /^Pending/)
    const board = page.locator('.cc-board')

    // A quick swipe sideways scrolls the board and moves no card.
    const source = await centre(card(pending, 'Fix login copy'))
    const before = await board.evaluate((el) => el.scrollLeft)
    const release = await finger(page, { x: source.x, y: source.y }, { x: source.x - 150, y: source.y }, 0, 10, 10)
    await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
    await release()
    await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before)
    expect(await titles(pending)).toEqual(['Write onboarding checklist', 'Fix login copy', RECONCILE, 'Renew the staging certificate'])
    await board.evaluate((el) => el.scrollTo({ left: 0 }))

    // Hold 200 ms, then move: the card is lifted and lands above the first card.
    const first = await centre(card(pending, 'Write onboarding checklist'))
    const at = await centre(card(pending, 'Fix login copy'))
    const let_go = await finger(page, { x: at.x, y: at.y }, { x: first.x, y: first.box.y + 6 }, 300, 12, 20)
    await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
    await let_go()
    await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
    expect((await storeTasks()).get('t-login-copy')!.order).toBeLessThan(1024)
  })

  test('T06.08 @drag BUG-042 a held touch at the right edge still scrolls the board sideways', async ({ page }) => {
    await open(page)
    const board = page.locator('.cc-board')
    const source = await centre(card(lane(page, /^Pending/), 'Fix login copy'))
    const edge = (await board.boundingBox())!
    expect(await board.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0)
    const release = await finger(page, source, { x: edge.x + edge.width - 10, y: source.y }, 300, 12, 20)
    await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
    await expect.poll(() => board.evaluate((el) => el.scrollLeft), { timeout: 1500 }).toBeGreaterThan(0)
    await release()
  })
})

// T06.11 (BUG-062): the centre rule. Released below a card's vertical centre the held card lands below that card, above the centre it lands above.
/**
 * Picks `held` up in Pending and carries it to `offset` px from the vertical centre of `target` (positive is below it) in 30 steps,
 * one straight move with no correction. Waits until the board has stopped moving and the live region has said where the card
 * is, then returns the pointer's place; the button stays down.
 */
async function carryNearCentre(page: Page, held: string, target: Locator, offset: number) {
  const box = (await target.boundingBox())!
  const edge = (await page.locator('.cc-board').boundingBox())!
  // At 1280 px the lane reaches the board's right edge: keep the pointer out of the autoscroll band.
  const x = Math.min(box.x + box.width / 2, edge.x + edge.width - 96)
  const y = box.y + box.height / 2 + offset
  await pickUp(page, card(lane(page, /^Pending/), held), { x, y }, 30)
  await scrollSettled(page)
  await expectStill(target)
  // The pointer's offset from the target's centre as the board is laid out now: a miss shows whether the aim or the product was off.
  const now = (await target.boundingBox())!
  test.info().annotations.push({ type: 'aim', description: `wanted ${offset} px from the centre, is ${Math.round(y - (now.y + now.height / 2))} px from it now` })
}

const sizes = [{ width: 1400, height: 900 }, { width: 1280, height: 900 }]

for (const size of sizes) {
  for (const [side, offset, position] of [['below', 8, 3], ['above', -8, 2]] as const) {
    test(`T06.11 @drag cross-lane drop just ${side} a card's centre lands ${side} it at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size)
      await open(page)
      const review = lane(page, /^In review/)
      const want = ['Tidy the README', 'Update the contributor guide', 'Check the footer links']
      want.splice(position - 1, 0, 'Fix login copy')
      await carryNearCentre(page, 'Fix login copy', card(review, 'Update the contributor guide'), offset)
      await page.mouse.up()
      await expect(liveRegion(page)).toHaveText(`Dropped Fix login copy in In review, position ${position} of 4.`)
      expect(await titles(review)).toEqual(want)
      expect((await storeTasks()).get('t-login-copy')!.status).toBe('review')
      await page.reload()
      expect(await titles(lane(page, /^In review/))).toEqual(want)
    })
  }
}

for (const [way, held, over, sides] of [
  ['up', 'Renew the staging certificate', 'Write onboarding checklist', [['below', 8, 2], ['above', -8, 1]]],
  ['down', 'Fix login copy', 'Renew the staging certificate', [['below', 8, 4], ['above', -8, 3]]],
] as const) {
  for (const [side, offset, position] of sides) {
    test(`T06.11 @drag reorder in one lane follows the same centre rule, ${way}, just ${side} the centre`, async ({ page }) => {
      await open(page)
      const pending = lane(page, /^Pending/)
      const want = (await titles(pending)).filter((t) => t !== held)
      want.splice(position - 1, 0, held)
      await carryNearCentre(page, held, card(pending, over), offset)
      await page.mouse.up()
      await expect(liveRegion(page)).toHaveText(`Dropped ${held} in Pending, position ${position} of 4.`)
      expect(await titles(pending)).toEqual(want)
      await page.reload()
      expect(await titles(lane(page, /^Pending/))).toEqual(want)
    })
  }
}

// T06.12 (BUG-065): the release is judged against the board as it rests, so a release right at the end of a move, while the
// cards are still being laid out again, lands where the pointer is: just below a card's centre below it, just above it above.
/** Carries `held` to `offset` px from the centre of `target` in one move and lets go at once: no wait for the board to settle. */
async function releaseAtOnce(page: Page, held: string, target: Locator, offset: number) {
  // Aim at the board as it rests: fonts arriving late re-wrap the cards, and a busy machine shows that after the page is visible.
  await page.evaluate(() => document.fonts.ready)
  await expectStill(target)
  const box = (await target.boundingBox())!
  const x = box.x + box.width / 2
  await pickUp(page, card(lane(page, /^Pending/), held), { x, y: box.y + box.height / 2 + offset }, 30)
  await page.mouse.up()
}

for (const [side, offset, position] of [['below', 8, 4], ['above', -8, 3]] as const) {
  test(`T06.12 @drag in-lane release just ${side} centre ${side === 'below' ? 'while cards animate ' : ''}lands ${side}`, async ({ page }) => {
    await open(page)
    const pending = lane(page, /^Pending/)
    const held = 'Fix login copy'
    const want = (await titles(pending)).filter((t) => t !== held)
    want.splice(position - 1, 0, held)
    await releaseAtOnce(page, held, card(pending, 'Renew the staging certificate'), offset)
    await expect(liveRegion(page)).toHaveText(`Dropped ${held} in Pending, position ${position} of 4.`)
    expect(await titles(pending)).toEqual(want)
    await page.reload()
    expect(await titles(lane(page, /^Pending/))).toEqual(want)
  })
}

// T16.25 (BUG-086): the Space that drops a card must not reach the grip as a click, which would open the Move menu.
const expectNoMoveMenu = async (page: Page, title: string) => {
  await expect(grip(page, title)).toBeFocused()
  await expect(grip(page, title)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('menu')).toHaveCount(0)
}

test('T16.25 @drag a keyboard drop with Space leaves focus on the grip and no Move menu', async ({ page }) => {
  await open(page)
  const live = liveRegion(page)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Picked up Fix login copy/)
  await firstMove(page, 'ArrowDown')
  await page.keyboard.press('Space')
  await expect(live).toHaveText('Dropped Fix login copy in Pending, position 3 of 4.')
  await expectNoMoveMenu(page, 'Fix login copy')
  // Hold off a moment: the menu must not open late either.
  await page.waitForTimeout(300)
  await expectNoMoveMenu(page, 'Fix login copy')
})

test('T16.25 @drag a keyboard cancel with Escape opens no Move menu', async ({ page }) => {
  await open(page)
  const live = liveRegion(page)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Picked up Fix login copy/)
  await firstMove(page, 'ArrowRight')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(live).toHaveText('Cancelled. Fix login copy is back in Pending.')
  await expectNoMoveMenu(page, 'Fix login copy')
})

test('T16.25 @drag the Move menu still opens after a keyboard drop', async ({ page }) => {
  await open(page)
  const live = liveRegion(page)
  await grip(page, 'Fix login copy').focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Picked up Fix login copy/)
  await firstMove(page, 'ArrowDown')
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Dropped/)
  await expectNoMoveMenu(page, 'Fix login copy')
  // The menu is not disabled by the drop: a click opens it, Escape closes it, and Enter on the grip opens it again.
  await grip(page, 'Fix login copy').click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.25 @drag axe after a keyboard drop in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    const live = liveRegion(page)
    await grip(page, 'Fix login copy').focus()
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Picked up Fix login copy/)
    await firstMove(page, 'ArrowDown')
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Dropped/)
    await expectNoMoveMenu(page, 'Fix login copy')
    await page.screenshot({ path: `test-results/shots/T16.25-drop-${colorScheme}.png` })
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
  })
}

// T16.28 (BUG-128): the bug's board at 1800 x 900. Pending is empty, In progress is Write, Reconcile (long, truncated), Wire,
// and Waiting for you holds Fix login copy and Renew the staging certificate, which sit lower than In progress's cards.
test.describe('T16.28 keyboard drag in a lane with a long card', () => {
  test.use({ viewport: { width: 1800, height: 900 } })

  /** Picks `title` up, presses `keys` (a pause after each, so the sensor sees them), and drops it. */
  async function keyboardMove(page: Page, title: string, keys: string[]) {
    const live = liveRegion(page)
    await page.getByRole('button', { name: new RegExp(`^Move ${title}`) }).focus()
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Picked up/)
    await firstMove(page, keys[0]!)
    for (const key of keys.slice(1)) {
      await page.keyboard.press(key)
      await page.waitForTimeout(150)
    }
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Dropped/)
  }

  async function bugBoard(page: Page) {
    await open(page)
    const inProgress = lane(page, /^In progress/)
    await keyboardMove(page, 'Fix login copy', ['ArrowRight', 'ArrowRight'])
    await keyboardMove(page, 'Renew the staging certificate', ['ArrowRight', 'ArrowRight'])
    await keyboardMove(page, 'Reconcile the quarterly', ['ArrowRight'])
    await keyboardMove(page, 'Write onboarding checklist', ['ArrowRight'])
    await keyboardMove(page, 'Wire calendar refresh', ['ArrowDown'])
    await expect.poll(() => titles(inProgress)).toEqual(['Write onboarding checklist', RECONCILE, 'Wire calendar refresh'])
    return inProgress
  }

  test('T16.28 @drag keyboard drag moves the first card down past a long card', async ({ page }) => {
    const inProgress = await bugBoard(page)
    const live = liveRegion(page)
    await grip(page, 'Write onboarding checklist').focus()
    await page.keyboard.press('Space')
    await expect(live).toHaveText('Picked up Write onboarding checklist. Position 1 of 3 in In progress.')
    await firstMove(page, 'ArrowDown')
    await expect(live).toHaveText('Moved to In progress, position 2 of 3.')
    await page.keyboard.press('ArrowDown')
    await expect(live).toHaveText('Moved to In progress, position 3 of 3.')
    await page.keyboard.press('Space')
    await expect(live).toHaveText('Dropped Write onboarding checklist in In progress, position 3 of 3.')
    await expectNoMoveMenu(page, 'Write onboarding checklist')
    const order = [RECONCILE, 'Wire calendar refresh', 'Write onboarding checklist']
    await expect.poll(() => titles(inProgress)).toEqual(order)
    await page.reload()
    await expect(card(inProgress, 'Wire calendar refresh')).toBeVisible()
    expect(await titles(inProgress)).toEqual(order)
    await page.screenshot({ path: 'test-results/shots/T16.28-after.png' })
  })

  test('T16.28 @drag keyboard drag moves up past a long card', async ({ page }) => {
    const inProgress = await bugBoard(page)
    const live = liveRegion(page)
    await grip(page, 'Wire calendar refresh').focus()
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Picked up Wire calendar refresh/)
    await firstMove(page, 'ArrowUp')
    await expect(live).toHaveText('Moved to In progress, position 2 of 3.')
    await page.keyboard.press('ArrowUp')
    await expect(live).toHaveText('Moved to In progress, position 1 of 3.')
    await page.keyboard.press('Escape')
    await expect(live).toHaveText('Cancelled. Wire calendar refresh is back in In progress.')
    await expect.poll(() => titles(inProgress)).toEqual(['Write onboarding checklist', RECONCILE, 'Wire calendar refresh'])
  })

  test('T16.28 @drag last position: ArrowDown does nothing and a Space drop opens no menu', async ({ page }) => {
    const inProgress = await bugBoard(page)
    const live = liveRegion(page)
    await grip(page, 'Wire calendar refresh').focus()
    await page.keyboard.press('Space')
    await expect(live).toHaveText(/^Picked up Wire calendar refresh/)
    const picked = await live.textContent()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(300)
    await expect(live).toHaveText(picked!)
    await page.keyboard.press('Space')
    await expect(live).toHaveText('Dropped Wire calendar refresh in In progress, position 3 of 3.')
    await expectNoMoveMenu(page, 'Wire calendar refresh')
    expect(await titles(inProgress)).toEqual(['Write onboarding checklist', RECONCILE, 'Wire calendar refresh'])
  })
})

test('T16.28 @drag short cards still move one step per key', async ({ page }) => {
  await open(page)
  const live = liveRegion(page)
  const waiting = lane(page, /^Waiting/)
  const [first, second] = await titles(waiting)
  await grip(page, first!).focus()
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Picked up/)
  await firstMove(page, 'ArrowDown')
  await expect(live).toHaveText('Moved to Waiting for you, position 2 of 2.')
  await page.keyboard.press('Space')
  await expect(live).toHaveText(/^Dropped/)
  await expect.poll(() => titles(waiting)).toEqual([second, first])
})
