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
