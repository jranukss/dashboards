import { expect, test, type Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.03: the docked request cards on the fake SDK (`#scenario:permission|question|plan`), through a task's own session so the board moves too.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(90_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const post = (path: string, body: object) => fetch(`${run.url}${path}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const log = (page: Page) => page.getByRole('log', { name: 'Session messages' })
const dockHeading = (page: Page, name: string | RegExp) => page.locator('.cc-session__dock').getByRole('heading', { name })

/** Starts the task's session with a scenario and returns its id; the page is not opened. */
async function start(prompt: string, taskId = 't-login-copy') {
  const made = await post('/api/sessions', { owner: { kind: 'task', taskId }, prompt })
  expect(made.status).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}

test('T16.03 allow once continues, the receipt stays in the log and the task leaves Waiting for you (AC 1, AC 2)', async ({ page }) => {
  const id = await start('Run the tests #scenario:permission')
  await page.goto(`${run.url}/sessions/${id}`)
  const card = page.getByRole('region', { name: 'Claude wants to run a command' })
  await expect(card).toBeVisible()
  await expect(card.getByText('npm test')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Deny' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Always allow' })).toBeVisible()
  await expect(log(page).getByText('Waiting for you')).toBeVisible()
  expect((await taskOf('t-login-copy')).status).toBe('waiting')

  await card.getByRole('button', { name: 'Allow once' }).click()
  await expect(card).toHaveCount(0)
  await expect(log(page).getByRole('group', { name: /Run `npm test`\? Allowed once/ })).toBeVisible()
  await expect(log(page).getByText(/they pass/)).toBeVisible()
  await expect.poll(async () => (await taskOf('t-login-copy')).status).not.toBe('waiting')
  // Focus never fell to the page: it is in the box.
  await expect(box(page)).toBeFocused()
})

test('T16.03 deny with a note: Claude gets the note and the receipt reads Denied with it (AC 3)', async ({ page }) => {
  const id = await start('Run the tests #scenario:permission')
  await page.goto(`${run.url}/sessions/${id}`)
  const card = page.getByRole('region', { name: 'Claude wants to run a command' })
  await card.getByRole('button', { name: 'Tell Claude what to do instead' }).click()
  await card.getByRole('textbox', { name: /Tell Claude what to do instead/ }).fill('Use pnpm')
  await card.getByRole('button', { name: 'Deny' }).click()
  await expect(log(page).getByRole('group', { name: /Denied: “Use pnpm”/ })).toBeVisible()
  await expect(log(page).getByText(/Use pnpm/).first()).toBeVisible()
  await expect(log(page).getByText('Understood, I did not run the tests. Use pnpm')).toBeVisible()
})

test('T16.03 question answers with Other are sent and listed; Send answers waits until every question has one (AC 4, AC 5)', async ({ page }) => {
  const id = await start('Ask me #scenario:question')
  await page.goto(`${run.url}/sessions/${id}`)
  const card = page.getByRole('region', { name: 'Claude has 2 questions' })
  const send = card.getByRole('button', { name: 'Send answers' })
  await expect(send).toBeDisabled()
  await expect(card.getByText('Answer every question to send.')).toBeVisible()
  await card.getByRole('radio', { name: /Keep it/ }).check()
  // Other with no text is not an answer to the second question.
  await card.getByRole('checkbox', { name: 'Other' }).check()
  await expect(send).toBeDisabled()
  await card.getByRole('textbox', { name: 'Your answer to: Which checks should run?' }).fill('Vitest')
  await expect(send).toBeEnabled()
  await card.getByRole('checkbox', { name: 'Lint' }).check()
  await send.click()
  const receipt = log(page).getByRole('group', { name: /Answered/ })
  await expect(receipt).toBeVisible()
  await expect(receipt).toContainText('Keep it')
  await expect(receipt).toContainText('Lint, Vitest')
  await expect(card).toHaveCount(0)
})

test('T16.24 an invisible Other answer cannot be sent; axe clean, light and dark (AC 1, AC 6)', async ({ page }) => {
  const id = await start('Ask me #scenario:question')
  const posts: string[] = []
  page.on('request', (req) => { if (req.method() === 'POST' && req.url().includes('/prompts/')) posts.push(req.url()) })
  for (const scheme of ['light', 'dark'] as const) {
    await readyForAxe(page, scheme, () => page.goto(`${run.url}/sessions/${id}`))
    const card = page.getByRole('region', { name: 'Claude has 2 questions' })
    const send = card.getByRole('button', { name: 'Send answers' })
    await card.getByRole('radio', { name: /Keep it/ }).check()
    await card.getByRole('checkbox', { name: 'Other' }).check()
    await card.getByRole('textbox', { name: 'Your answer to: Which checks should run?' }).click()
    await page.keyboard.insertText('\u200b\u200b')
    await expect(send).toBeDisabled()
    await expect(card.getByText('Answer every question to send.')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  }
  expect(posts).toEqual([])
})

test('T16.03 plan approval with Accept edits sets the mode and Claude starts (AC 6)', async ({ page }) => {
  const id = await start('Plan it #scenario:plan')
  await page.goto(`${run.url}/sessions/${id}`)
  const card = page.getByRole('region', { name: 'Claude has a plan' })
  await expect(card.getByText('Read the code')).toBeVisible()
  await card.getByRole('button', { name: 'Start with Accept edits' }).click()
  await expect(log(page).getByRole('group', { name: /Plan approved/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accept edits, permission mode' })).toBeVisible()
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.permissionMode).toBe('acceptEdits')
})

test('T16.03 Respond from Home focuses the waiting card heading and Enter approves nothing (AC 8)', async ({ page }) => {
  const id = await start('Run the tests #scenario:permission')
  await page.goto(`${run.url}/`)
  const row = page.getByRole('button', { name: 'Respond to Fix login copy' })
  await expect(row).toBeVisible()
  await row.click()
  await expect(page).toHaveURL(`${run.url}/sessions/${id}`)
  const heading = dockHeading(page, 'Claude wants to run a command')
  await expect(heading).toBeFocused()
  await page.keyboard.press('Enter')
  const live = await (await fetch(`${run.url}/api/sessions/${id}/live`)).json()
  expect(live.prompts).toHaveLength(1)
  await expect(heading).toBeVisible()
})

test('T16.03 no toast and the board still waits while Juan is looking at the session (AC 9)', async ({ page }) => {
  const id = await start('Hello #scenario:reply')
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(log(page).getByText(/fake Claude/)).toBeVisible()
  await box(page).fill('Run the tests #scenario:permission')
  await box(page).press('Enter')
  await expect(dockHeading(page, 'Claude wants to run a command')).toBeVisible()
  await expect.poll(async () => (await taskOf('t-login-copy')).status).toBe('waiting')
  await page.waitForTimeout(600)
  await expect(page.getByRole('alert').filter({ hasText: /Claude needs/ })).toHaveCount(0)
})

test('T16.03 answered in two windows: the second answer changes nothing and the card shows the answer that won (AC 12)', async ({ browser, page }) => {
  const id = await start('Run the tests #scenario:permission')
  await page.goto(`${run.url}/sessions/${id}`)
  const second = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
  await second.goto(`${run.url}/sessions/${id}`)
  await expect(dockHeading(second, 'Claude wants to run a command')).toBeVisible()

  await page.getByRole('button', { name: 'Deny' }).click()
  await expect(log(second).getByRole('group', { name: /Run `npm test`\? Denied/ })).toBeVisible()
  await expect(dockHeading(second, 'Claude wants to run a command')).toHaveCount(0)
  const late = await post(`/api/sessions/${id}/prompts/${(await (await fetch(`${run.url}/api/sessions/${id}/live`)).json()).prompts[0]?.promptId ?? 'gone'}`, { reply: { allow: 'once' } })
  expect(late.status).toBe(404)
  await expect(log(page).getByText('Understood, I did not run the tests.')).toBeVisible()
  await second.context().close()
})

test('T16.03 area keys visit the waiting card heading, and skip it when nothing waits (AC 14)', async ({ page }) => {
  const id = await start('Run the tests #scenario:permission')
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(dockHeading(page, 'Claude wants to run a command')).toBeVisible()
  await box(page).focus()
  await page.keyboard.press('Control+BracketRight')
  await expect(page.getByRole('radio', { name: 'Chat' })).toBeFocused()
  await page.keyboard.press('Control+BracketRight')
  await expect(log(page)).toBeFocused()
  await page.keyboard.press('Control+BracketRight')
  await expect(dockHeading(page, 'Claude wants to run a command')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dockHeading(page, 'Claude wants to run a command')).toBeVisible()
  await page.keyboard.press('Control+BracketRight')
  await expect(box(page)).toBeFocused()

  await page.getByRole('button', { name: 'Allow once' }).click()
  await expect(dockHeading(page, 'Claude wants to run a command')).toHaveCount(0)
  await box(page).focus()
  await page.keyboard.press('Control+BracketRight')
  await page.keyboard.press('Control+BracketRight')
  await expect(log(page)).toBeFocused()
  await page.keyboard.press('Control+BracketRight')
  await expect(box(page)).toBeFocused()
})

test('T16.03 the dock keeps within 60% of a 700 px window and scrolls inside; axe clean with a card, light and dark, 1280 and 360 (AC 11, AC 13)', async ({ page }) => {
  const id = await start('Ask me #scenario:question')
  for (const scheme of ['light', 'dark'] as const) {
    for (const size of [{ width: 1280, height: 700 }, { width: 360, height: 700 }]) {
      await page.setViewportSize(size)
      await readyForAxe(page, scheme, () => page.goto(`${run.url}/sessions/${id}`))
      const card = page.getByRole('region', { name: 'Claude has 2 questions' })
      await expect(card).toBeVisible()
      const height = (await card.boundingBox())!.height
      expect(height).toBeLessThanOrEqual(420.5)
      await expect(log(page)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    }
  }
})

test('T16.23 a project session waiting while Juan is on the board shows C-TOAST-2; Respond focuses the card heading (AC 1, AC 3)', async ({ page }) => {
  // The default store has tasks that already wait; the toast counts everything Home counts, so only the session is left waiting.
  const state = await run.state()
  const active = new Set(state.projects.filter((p: { closedAt?: number }) => p.closedAt === undefined).map((p: { id: string }) => p.id))
  for (const waiting of state.tasks.filter((t: Task) => t.status === 'waiting' && (t.projectId === undefined || active.has(t.projectId)))) {
    const moved = await post('/api/commands', { type: 'task.move', payload: { id: waiting.id, status: 'progress' }, expect: { status: 'waiting' } })
    expect(moved.ok).toBe(true)
  }
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.getByRole('heading', { name: 'Playground', level: 1 })).toBeVisible()
  const made = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, title: 'Tidy the footer', prompt: 'Run the tests #scenario:permission' })
  expect(made.status).toBe(201)
  const id = ((await made.json()) as { sessionId: string }).sessionId
  const toast = page.getByRole('alert').filter({ hasText: 'Claude needs an answer in Playground · Tidy the footer' })
  await expect(toast).toBeVisible({ timeout: 15_000 })
  await toast.getByRole('button', { name: 'Respond' }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/${id}`)
  const heading = dockHeading(page, 'Claude wants to run a command')
  await expect(heading).toBeFocused()
  await page.keyboard.press('Enter')
  const live = await (await fetch(`${run.url}/api/sessions/${id}/live`)).json()
  expect(live.prompts).toHaveLength(1)
})

// T16.22: a docked card is heading, a scrolling middle and a foot that never scrolls; the log and the card keep their floors (TR-044, BUG-111).
const REM = 16
type Rect = { x: number; y: number; width: number; height: number }
const rectOf = async (page: Page, selector: string): Promise<Rect> => {
  const found = await page.locator(selector).first().boundingBox()
  expect(found, selector).not.toBeNull()
  return found!
}
const within = (inner: Rect, outer: Rect) => inner.y >= outer.y - 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5 && inner.x >= outer.x - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const pageScroll = (page: Page) => page.evaluate(() => ({ up: document.documentElement.scrollHeight - window.innerHeight, sideways: document.documentElement.scrollWidth - window.innerWidth }))
/** How much taller the page is than the same page with no card: the window's own shell (the sidebar, stacked under 824 px) is not the card's doing. */
async function extraScroll(page: Page, size: { width: number; height: number }) {
  const now = (await pageScroll(page)).up
  const plain = await start('Hello', 't-onboarding')
  await page.setViewportSize(size)
  await page.goto(`${run.url}/sessions/${plain}`)
  await expect(box(page)).toBeVisible()
  return now - (await pageScroll(page)).up
}
const logHeight = async (page: Page) => (await rectOf(page, '[role=log]')).height
const open = async (page: Page, prompt: string, size: { width: number; height: number }, ready: string | RegExp = 'Claude wants to run a command') => {
  const id = await start(prompt)
  await page.setViewportSize(size)
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(dockHeading(page, ready)).toBeVisible()
  return id
}
const KINDS: Array<[string, string, string]> = [
  ['command', 'Run the tests #scenario:permission', 'Claude wants to run a command'],
  ['edit', 'Change it #scenario:edit', 'Claude wants to edit a file'],
  ['plan', 'Plan it #scenario:plan', 'Claude has a plan'],
  ['question', 'Ask me #scenario:question', 'Claude has 2 questions'],
]

test('T16.22 a tall docked question card keeps its heading, Send answers and its reason in view; only the middle scrolls (AC 1)', async ({ page }) => {
  await open(page, 'Ask me #scenario:question', { width: 1440, height: 560 }, 'Claude has 2 questions')
  const card = await rectOf(page, '.cc-prompt--docked')
  const scroll = page.locator('.cc-prompt--docked .cc-prompt__scroll')
  expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  for (const part of ['.cc-prompt__head', '.cc-prompt__foot', '.cc-prompt__why']) expect(within(await rectOf(page, `.cc-prompt--docked ${part}`), card), part).toBe(true)
  await expect(page.getByRole('button', { name: 'Send answers' })).toBeInViewport({ ratio: 1 })
  const before = { head: await rectOf(page, '.cc-prompt__head'), foot: await rectOf(page, '.cc-prompt__foot'), first: await rectOf(page, '.cc-q') }
  await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight))
  expect(await rectOf(page, '.cc-prompt__head')).toEqual(before.head)
  expect(await rectOf(page, '.cc-prompt__foot')).toEqual(before.foot)
  expect((await rectOf(page, '.cc-q')).y).toBeLessThan(before.first.y)
  expect((await rectOf(page, '.cc-prompt__foot')).y).toBeGreaterThan((await rectOf(page, '.cc-prompt__scroll')).y)
})

test('T16.22 every focused control in a tall docked card is fully visible: inside the middle or in the foot (AC 2)', async ({ page }) => {
  await open(page, 'Ask me #scenario:question', { width: 1440, height: 560 }, 'Claude has 2 questions')
  const card = page.getByRole('region', { name: 'Claude has 2 questions' })
  await card.getByRole('radio', { name: /Keep it/ }).check()
  await card.getByRole('checkbox', { name: 'Other' }).check()
  await card.getByRole('textbox', { name: /Your answer to/ }).fill('Vitest')
  await dockHeading(page, 'Claude has 2 questions').focus()
  const middle = await rectOf(page, '.cc-prompt__scroll')
  const foot = await rectOf(page, '.cc-prompt__foot')
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const r = (el.closest('label') ?? el).getBoundingClientRect()
      return { name: el.textContent ?? '', box: { x: r.x, y: r.y, width: r.width, height: r.height }, inCard: !!el.closest('.cc-prompt--docked') }
    })
    if (!focused.inCard) break
    expect(within(focused.box, middle) || within(focused.box, foot), `${i}: ${focused.name}`).toBe(true)
    if (focused.name.startsWith('Send answers')) return
  }
  throw new Error('Send answers was never reached')
})

test('T16.22 long-diff permission card: the rule sits above the buttons, the note link scrolls, Tab follows the picture (AC 3)', async ({ page }) => {
  await open(page, 'Change it #scenario:edit', { width: 1280, height: 700 }, 'Claude wants to edit a file')
  const card = page.getByRole('region', { name: 'Claude wants to edit a file' })
  const foot = card.locator('.cc-prompt__foot')
  const rule = await foot.locator('.cc-prompt__rule').boundingBox()
  const actions = await foot.locator('.cc-prompt__actions').boundingBox()
  expect(rule!.y + rule!.height).toBeLessThanOrEqual(actions!.y)
  await expect(foot.getByRole('button', { name: 'Always allow' })).toBeVisible()
  await expect(foot.locator('.cc-prompt__rule')).toBeVisible()
  const link = card.locator('.cc-prompt__scroll').getByRole('button', { name: 'Tell Claude what to do instead' })
  await expect(link).toHaveCount(1)
  await expect(foot.getByRole('button', { name: 'Tell Claude what to do instead' })).toHaveCount(0)
  expect(await card.locator('.cc-prompt__scroll').evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await dockHeading(page, 'Claude wants to edit a file').focus()
  const order: string[] = []
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    order.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')?.replace(/ to .*/, '') ?? document.activeElement?.textContent ?? ''))
  }
  expect(order).toEqual(['Changes', 'Tell Claude what to do instead', 'Allow once', 'Always allow', 'Deny'])
})

test('T16.22 a plan card keeps its buttons in view while the plan text scrolls (AC 4)', async ({ page }) => {
  await open(page, 'Plan it #scenario:plan', { width: 1280, height: 700 }, 'Claude has a plan')
  const card = await rectOf(page, '.cc-prompt--docked')
  for (const name of ['Start with Accept edits', 'Start and ask before edits', 'Keep planning']) {
    expect(within((await page.getByRole('button', { name }).boundingBox())!, card), name).toBe(true)
  }
  expect(within(await rectOf(page, '.cc-prompt__head'), card)).toBe(true)
})

test('T16.22 a short permission card keeps its natural height, at least dock-min, with no empty scroller (AC 5)', async ({ page }) => {
  await open(page, 'Run the tests #scenario:permission', { width: 1440, height: 900 })
  const card = await rectOf(page, '.cc-prompt--docked')
  expect(card.height).toBeGreaterThanOrEqual(15 * REM - 0.5)
  expect(card.height).toBeLessThan(0.6 * 900)
  const scroll = page.locator('.cc-prompt--docked .cc-prompt__scroll')
  expect(await scroll.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  const foot = await rectOf(page, '.cc-prompt__foot')
  expect(Math.abs(foot.y + foot.height - (card.y + card.height))).toBeLessThanOrEqual(1)
})

for (const [kind, prompt, heading] of KINDS) {
  test(`T16.22 1280 x 700, ${kind} card: the log keeps 96 px, the card is whole and the page does not scroll (AC 6)`, async ({ page }) => {
    await open(page, prompt, { width: 1280, height: 700 }, heading)
    expect(await logHeight(page)).toBeGreaterThanOrEqual(6 * REM - 0.5)
    const card = await rectOf(page, '.cc-prompt--docked')
    expect(within(await rectOf(page, '.cc-prompt__head'), card)).toBe(true)
    expect(within(await rectOf(page, '.cc-prompt__foot'), card)).toBe(true)
    expect(within(card, { x: 0, y: 0, width: 1280, height: 700 })).toBe(true)
    const frame = await rectOf(page, '.cc-session')
    const composer = await rectOf(page, '.cc-composer')
    expect(composer.y + composer.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5)
    expect(await extraScroll(page, { width: 1280, height: 700 })).toBeLessThanOrEqual(0)
  })
}

test('T16.22 800 x 600: the log keeps 96 px, the card 15rem and the page scrolls a little, never sideways (AC 7)', async ({ page }) => {
  await open(page, 'Ask me #scenario:question', { width: 800, height: 600 }, 'Claude has 2 questions')
  expect(await logHeight(page)).toBeGreaterThanOrEqual(6 * REM - 0.5)
  expect((await rectOf(page, '.cc-prompt--docked')).height).toBeGreaterThanOrEqual(15 * REM - 0.5)
  expect((await pageScroll(page)).sideways).toBeLessThanOrEqual(0)
  const extra = await extraScroll(page, { width: 800, height: 600 })
  expect(extra).toBeGreaterThan(35)
  expect(extra).toBeLessThan(75)
})

test('T16.22 360 x 700: the page scrolls up and down, never sideways; the card is 20rem; the composer is whole (AC 8)', async ({ page }) => {
  await open(page, 'Run the tests #scenario:permission', { width: 360, height: 700 })
  const scrolled = await pageScroll(page)
  expect(scrolled.up).toBeGreaterThan(0)
  expect(scrolled.sideways).toBeLessThanOrEqual(0)
  expect(await logHeight(page)).toBeGreaterThanOrEqual(6 * REM - 0.5)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const card = await rectOf(page, '.cc-prompt--docked')
  expect(card.height).toBeGreaterThanOrEqual(20 * REM - 0.5)
  const view = { x: 0, y: 0, width: 360, height: 700 }
  expect(within(await rectOf(page, '.cc-prompt__foot'), view)).toBe(true)
  expect(within(await rectOf(page, '.cc-composer'), view)).toBe(true)
  expect(within(card, view)).toBe(true)
})

test('T16.22 three docked cards: the dock scrolls, each card keeps 15rem and the log keeps 96 px (AC 9)', async ({ page }) => {
  const id = await start('Run three #scenario:three')
  await page.setViewportSize({ width: 1280, height: 700 })
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(page.locator('.cc-prompt--docked')).toHaveCount(3)
  const dock = page.locator('.cc-session__dock')
  expect(await dock.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  expect(await logHeight(page)).toBeGreaterThanOrEqual(6 * REM - 0.5)
  const cards = await page.locator('.cc-prompt--docked').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height))
  for (const height of cards) expect(height).toBeGreaterThanOrEqual(15 * REM - 0.5)
  const first = await page.locator('.cc-prompt--docked').first().evaluate((el) => ({ head: el.querySelector('.cc-prompt__head') !== null, foot: el.querySelector('.cc-prompt__foot') !== null }))
  expect(first).toEqual({ head: true, foot: true })
  const feet = await page.locator('.cc-prompt__foot').evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }))
  expect(overlaps(feet[0]!, feet[1]!)).toBe(false)
  expect(overlaps(feet[1]!, feet[2]!)).toBe(false)
})

for (const size of [{ width: 1280, height: 700 }, { width: 360, height: 700 }]) {
  test(`T16.22 ${size.width} x ${size.height}: "New messages" sits at the right edge, clear of the status line and the chip (AC 10)`, async ({ page }) => {
    const id = await start('Hello')
    await page.setViewportSize(size)
    await page.goto(`${run.url}/sessions/${id}`)
    for (let n = 1; n <= 8; n++) {
      const sent = await post(`/api/sessions/${id}/send`, { text: `Message number ${n}: ${'a fairly long line of text that wraps. '.repeat(3)}` })
      expect(sent.status).toBe(200)
    }
    await expect(log(page).getByText(/^Hello\. This is the fake Claude/)).toHaveCount(9, { timeout: 60_000 })
    await log(page).evaluate((el) => (el.scrollTop = 0))
    const sent = await post(`/api/sessions/${id}/send`, { text: 'Change it #scenario:edit' })
    expect(sent.status).toBe(200)
    await expect(dockHeading(page, 'Claude wants to edit a file')).toBeVisible()
    await log(page).evaluate((el) => (el.scrollTop = 0))
    await post(`/api/sessions/${id}/send`, { text: 'one more' })
    const more = page.getByRole('button', { name: 'New messages' })
    await expect(more).toBeVisible()
    expect(await logHeight(page)).toBeLessThan(12 * REM)
    const pill = (await more.boundingBox())!
    const region = (await log(page).boundingBox())!
    expect(pill.x + pill.width / 2).toBeGreaterThan(region.x + region.width / 2)
    for (const other of [log(page).getByText('Waiting for you'), page.locator('.cc-shead [class*=badge]')]) {
      const found = await other.first().boundingBox()
      if (found) expect(overlaps(pill, found)).toBe(false)
    }
  })
}

test('T16.22 no card: the log and the page keep their sizes at 1440 x 900 and 360 x 700 (AC 11)', async ({ page }) => {
  const id = await start('Hello')
  for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 700 }]) {
    await page.setViewportSize(size)
    await page.goto(`${run.url}/sessions/${id}`)
    await expect(box(page)).toBeVisible()
    expect((await pageScroll(page)).up).toBeLessThanOrEqual(0)
    const composer = await rectOf(page, '.cc-composer')
    const frame = await rectOf(page, '.cc-session')
    expect(composer.y + composer.height).toBeLessThanOrEqual(frame.y + frame.height + 1)
    expect(await logHeight(page)).toBeGreaterThan(size.height === 900 ? 400 : 150)
  }
})

test('T16.22 axe: the session page with a docked card, light and dark, 1440 and 360 (AC 12)', async ({ page }) => {
  const id = await start('Change it #scenario:edit')
  for (const scheme of ['light', 'dark'] as const) {
    for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 700 }]) {
      await page.setViewportSize(size)
      await readyForAxe(page, scheme, () => page.goto(`${run.url}/sessions/${id}`))
      await expect(dockHeading(page, 'Claude wants to edit a file')).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    }
  }
})

test('T16.22 BUG-121: three queued rows at 360 x 800 leave the log its 96 px and nothing paints over the composer', async ({ page }) => {
  const id = await start('Go slowly #scenario:slow')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${run.url}/sessions/${id}`)
  const stop = page.getByRole('button', { name: 'Stop' })
  await expect(stop).toBeVisible()
  for (const text of ['one', 'two', 'three']) {
    await box(page).fill(text)
    await box(page).press('Enter')
    await expect(page.getByRole('group', { name: `Queued: ${text}` })).toBeVisible()
  }
  expect(await logHeight(page)).toBeGreaterThanOrEqual(6 * REM - 0.5)
  const scroller = await rectOf(page, '[role=log]')
  const composer = await rectOf(page, '.cc-composer')
  expect(scroller.y + scroller.height).toBeLessThanOrEqual(composer.y + 0.5)
  expect((await pageScroll(page)).sideways).toBeLessThanOrEqual(0)
  await stop.click()
})
