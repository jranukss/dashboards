import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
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
  const task = (await storeTasks()).get('t-onboarding')!
  expect(task.status).toBe('progress')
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
  await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 30_000 })
  await expect(grip(page, 'Fix login copy')).not.toHaveAttribute('title', CANNOT_SAVE)
  await dragTo(page, card(pending, 'Fix login copy'), card(pending, 'Write onboarding checklist'), 'top')
  await expect.poll(() => titles(pending)).toEqual(['Fix login copy', 'Write onboarding checklist', RECONCILE, 'Renew the staging certificate'])
  expect(requests.length).toBe(1)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T06.02 @drag axe with a card lifted in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await dragTo(page, card(lane(page, /^Pending/), 'Fix login copy'), card(lane(page, /^In review/), 'Tidy the README'), 'top', false)
    await expect(page.locator('.cc-task--dragging')).toHaveCount(1)
    await page.screenshot({ path: `test-results/shots/T06.02-lifted-${colorScheme}.png` })
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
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
})
