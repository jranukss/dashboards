import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { median } from '../perf.ts'
import { startFixtureServer } from '../fixture-server.ts'

// R-Q-4 budgets on the `big` fixture store (500 tasks, 50 projects, 30 linked sessions), served from the production build
// (`CC_FIXTURE_BUILT`): the dev server runs React's development build, whose renders are several times slower than the
// app Juan runs. A board renders in under 100 ms, Home in under 150 ms, and no main-thread task during a drag runs
// over 16 ms (one frame at 60 Hz).
// Like the unit perf tests, a median over budget is measured once more after a pause, and the budget is never raised.
const BOARD_MS = 100
const HOME_MS = 150
const FRAME_MS = 16
const RUNS = 7

let run: Awaited<ReturnType<typeof startFixtureServer>>

const vite = path.resolve(import.meta.dirname, '../../node_modules/vite/bin/vite.js')

/** The same two builds as `npm run build`, minus the type check that `npm run verify` has already run. */
function build() {
  for (const args of [['build'], ['build', '--ssr', 'server/main.ts', '--outDir', 'dist-server']]) {
    const result = spawnSync(process.execPath, [vite, ...args], { cwd: path.resolve(import.meta.dirname, '../..'), encoding: 'utf8' })
    if (result.status !== 0) throw new Error(`vite ${args.join(' ')} failed:\n${result.stdout}\n${result.stderr}`)
  }
}

test.beforeAll(async () => {
  test.setTimeout(180_000)
  build()
  run = await startFixtureServer('big', undefined, { CC_FIXTURE_BUILT: '1' })
})

test.afterAll(async () => {
  await run.stop()
})

test.use({ viewport: { width: 1440, height: 1100 } })

/** The project with the most tasks (the first one on a tie): the biggest board. */
async function biggestProject() {
  const { tasks } = await run.state()
  const counts = new Map<string, number>()
  for (const t of tasks) if (t.projectId) counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]
}

/**
 * Clicks the in-app link to `href` and resolves with the milliseconds until `ready` holds in the DOM and the
 * next frame has been produced: the time from the click to a page Juan can look at, data already loaded.
 */
function timeNavigation(page: Page, href: string, ready: string, count: number): Promise<number> {
  return page.evaluate(
    ([target, selector, wanted]) =>
      new Promise<number>((resolve, reject) => {
        const link = document.querySelector<HTMLAnchorElement>(`a[href="${target}"]`)
        if (!link) return reject(new Error(`no link to ${target}`))
        const start = performance.now()
        const done = () => {
          if (document.querySelectorAll(selector).length < (wanted as number)) return
          observer.disconnect()
          requestAnimationFrame(() => resolve(performance.now() - start))
        }
        const observer = new MutationObserver(done)
        observer.observe(document.body, { childList: true, subtree: true })
        link.click()
      }),
    [href, ready, count] as const,
  )
}

async function withinBudget(label: string, budget: number, measure: () => Promise<number>) {
  const sample = async () => {
    const times: number[] = []
    for (let i = 0; i < RUNS; i++) times.push(await measure())
    const result = median(times)
    console.log(`${label}: median ${result.toFixed(1)} ms of ${RUNS} runs (${times.map((t) => t.toFixed(1)).join(', ')})`)
    return result
  }
  await measure()
  const first = await sample()
  if (first <= budget) return
  await new Promise((resolve) => setTimeout(resolve, 250))
  const second = await sample()
  expect(second, `${label}: medians ${first.toFixed(1)} ms and ${second.toFixed(1)} ms are both over the ${budget} ms budget`).toBeLessThanOrEqual(budget)
}

/** The task cards and project cards that a settled page shows; the counts a timed navigation waits for. */
const TASK_CARDS = '.cc-task'
const PROJECT_CARDS = 'a.cc-proj'

test('T13.01 the biggest board renders in under 100 ms and Home in under 150 ms after the data is loaded', async ({ page }) => {
  const project = await biggestProject()
  await page.goto(`${run.url}/projects/${project}`)
  await expect(page.locator(TASK_CARDS).first()).toBeVisible()
  const taskCards = await page.locator(TASK_CARDS).count()
  await page.goto(`${run.url}/`)
  await expect(page.locator(PROJECT_CARDS).first()).toBeVisible()
  const projectCards = await page.locator(PROJECT_CARDS).count()
  expect(projectCards).toBe(50)

  // Both budgets are measured on the same walk: Home to the board and back, so each page is rendered from the sidebar link.
  await withinBudget('board render', BOARD_MS, async () => {
    const board = await timeNavigation(page, `/projects/${project}`, TASK_CARDS, taskCards)
    await expect(page.locator(TASK_CARDS)).toHaveCount(taskCards)
    await timeNavigation(page, '/', PROJECT_CARDS, projectCards)
    return board
  })
  await withinBudget('Home render', HOME_MS, async () => {
    await timeNavigation(page, `/projects/${project}`, TASK_CARDS, taskCards)
    return timeNavigation(page, '/', PROJECT_CARDS, projectCards)
  })
})

interface TraceEvent {
  name: string
  ph: string
  dur?: number
  tid: number
  args?: { name?: string }
}

/** Every main-thread task in a Chromium trace, in milliseconds: a task over a frame's 16 ms is a frame that drops. */
function mainThreadTasks(trace: { traceEvents: TraceEvent[] }): number[] {
  const mains = new Set(trace.traceEvents.filter((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => e.tid))
  return trace.traceEvents.filter((e) => e.name === 'RunTask' && e.ph === 'X' && mains.has(e.tid)).map((e) => (e.dur ?? 0) / 1000)
}

/** The box of `locator` once two reads in a row agree: the board has stopped moving, so a box taken now is where the pointer will find the element. */
async function settledBox(locator: Locator) {
  let last = ''
  await expect
    .poll(async () => {
      const now = JSON.stringify(await locator.boundingBox())
      const settled = now !== 'null' && now === last
      last = now
      return settled
    })
    .toBe(true)
  return (await locator.boundingBox())!
}

test('T13.01 @drag dragging a card across lanes on the biggest board has no frame over 16 ms', async ({ page, browser }, testInfo) => {
  const project = await biggestProject()
  await page.goto(`${run.url}/projects/${project}`)
  const source = page.locator('.cc-lane').first().locator('.cc-task').first()
  await expect(source).toBeVisible()
  const lanes = page.getByRole('region', { name: /^(Pending|In progress|Waiting|In review|Done)/ })
  const target = lanes.nth(2)
  const from = await settledBox(source)
  const to = await settledBox(target)
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }

  // A first lift and cancel warms the code paths, as the app is by Juan's second drag of the day.
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 10 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)

  await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] })
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 60 })
  await page.mouse.up()
  await expect(page.locator('.cc-task--dragging')).toHaveCount(0)
  const buffer = await browser.stopTracing()
  await testInfo.attach('drag-trace.json', { body: buffer, contentType: 'application/json' })

  const tasks = mainThreadTasks(JSON.parse(buffer.toString('utf8')))
  expect(tasks.length).toBeGreaterThan(30)
  const slowest = Math.max(...tasks)
  console.log(`drag: ${tasks.length} main-thread tasks, slowest ${slowest.toFixed(1)} ms`)
  expect(slowest).toBeLessThanOrEqual(FRAME_MS)
})
