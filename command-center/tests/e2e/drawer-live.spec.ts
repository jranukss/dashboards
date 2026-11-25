import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, findTranscript, lastEntry, transcriptWriter, workLines } from '../fixtures/claude-lines.mjs'
import { tempFolder } from '../fixtures/sandbox.ts'

// The drawer's live banner, conversation, session details and run failures (T07.07) on the `default` store, with the stub standing in for
// `claude` (ADR-011) and the opener log standing in for the OS (R-Q-3). t-working is a background session (fx-working), t-review-1 a desktop one
// in review (fx-finished). Every test has a server of its own, because it appends to the transcripts or starts runs.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let argsLog = ''

test.beforeEach(() => {
  test.setTimeout(120_000)
  argsLog = path.join(tempFolder('cc-drawer-live-'), 'args.log')
  writeFileSync(argsLog, '')
})
test.afterEach(async () => {
  // A run a failed test left alive must not outlive it.
  for (const task of (await run?.state().catch(() => undefined))?.tasks ?? []) {
    if (task.session?.pid !== undefined && alive(task.session.pid)) process.kill(task.session.pid)
  }
  await run?.stop().catch(() => {})
})

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const drawer = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })
const claudeHome = () => /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim()

async function serve(env: Record<string, string> = {}) {
  run = await startFixtureServer('default', undefined, { CC_CLAUDE_ARGS_LOG: argsLog, ...env })
}

/** Appends lines to a fixture transcript as Claude would. */
function append(id: string, make: (w: ReturnType<typeof transcriptWriter>, cwd: string) => ReturnType<typeof workLines>) {
  const file = findTranscript(claudeHome(), id)!
  const last = lastEntry(file)!
  const w = transcriptWriter({ sessionId: last.sessionId!, cwd: last.cwd as string, entrypoint: last.entrypoint as 'sdk-cli', parentUuid: last.uuid })
  appendLines(file, make(w, last.cwd as string))
}

/** A background run of Fix login copy through the old route: nothing in the UI starts one any more (T16.04), the code stays until E18. */
async function startInBackground(prompt: string) {
  const made = await fetch(`${run.url}/api/claude/start`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ taskId: 't-login-copy', mode: 'background', prompt }) })
  expect(made.status).toBe(200)
}

test('T07.07 the working banner shows the activity, since when and Open in Claude on a desktop session (AC 1)', async ({ page }) => {
  await serve()
  // Claude picks fx-finished up again: the follower moves the task back to In progress.
  append('fx-finished', (w, cwd) => [...workLines(w, cwd), w.toolUse('Grep', { pattern: 'refresh', path: cwd })])
  await page.goto(`${run.url}/projects/p-playground?task=t-review-1`)
  const dialog = drawer(page, 'Tidy the README')
  const banner = dialog.getByRole('region', { name: 'Claude is working' })
  await expect(banner).toContainText(/Claude is working\. Searching for refresh, started .+ ago in the Claude desktop app\./, { timeout: 15_000 })
  await expect(banner.getByRole('button', { name: 'Open in Claude' })).toBeVisible()
  // The footer does not repeat the button the banner has.
  await expect(dialog.getByRole('button', { name: 'Open in Claude' })).toHaveCount(1)
  await expect(banner.getByRole('button', { name: 'Stop' })).toHaveCount(0)
})

test('T07.07 new messages appear within 3 s and the scroll position is kept when Juan scrolled up (AC 2)', async ({ page }) => {
  await serve()
  append('fx-working', (w, cwd) => Array.from({ length: 40 }, (_, i) => w.toolUse('Read', { file_path: path.join(cwd, `file${i}.ts`) })))
  await page.goto(`${run.url}/projects/p-playground?task=t-working`)
  const dialog = drawer(page, 'Wire calendar refresh')
  const log = dialog.getByRole('log')
  await expect(log).toContainText('Read file39.ts')
  await log.evaluate((el) => (el.scrollTop = 0))
  await expect.poll(() => log.evaluate((el) => el.scrollTop)).toBe(0)

  // Two of the same step in a row: the second looks like the last line, and is still new.
  append('fx-working', (w, cwd) => [w.toolUse('Read', { file_path: path.join(cwd, 'file39.ts') })])
  await expect(dialog.getByRole('button', { name: 'New message' })).toBeVisible({ timeout: 3000 })
  expect(await log.evaluate((el) => el.scrollTop)).toBe(0)
  await dialog.getByRole('button', { name: 'New message' }).click()
  await expect(log.locator('.cc-msg--tool').filter({ hasText: 'Read file39.ts' })).toHaveCount(2)
})

test('T07.07 Show earlier messages keeps focus in the drawer and the place in the log (QA07.07-01, BUG-074)', async ({ page }) => {
  await serve()
  append('fx-working', (w, cwd) => Array.from({ length: 120 }, (_, i) => w.toolUse('Read', { file_path: path.join(cwd, `file${i}.ts`) })))
  await page.goto(`${run.url}/projects/p-playground?task=t-working`)
  const dialog = drawer(page, 'Wire calendar refresh')
  const log = dialog.getByRole('log')
  await expect(log).toContainText('Read file119.ts')
  await log.evaluate((el) => (el.scrollTop = 0))
  // Where one line sits in the log's box: the same line, in the same place, before and after.
  const place = (text: string) =>
    log.evaluate((el, t) => {
      const line = [...el.querySelectorAll('.cc-msg')].find((m) => m.textContent?.includes(t))!
      return Math.round(line.getBoundingClientRect().top - el.getBoundingClientRect().top)
    }, text)
  const before = await place('Read file70.ts')
  await dialog.getByRole('button', { name: 'Show earlier messages' }).focus()
  await page.keyboard.press('Enter')
  await expect(log).toBeFocused()
  expect(await place('Read file70.ts')).toBe(before)
  await expect(dialog.getByRole('button', { name: 'New message' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test("T07.07 a finished session ends with Claude's final message highlighted and Open in Claude in the footer (AC 3)", async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=t-review-1`)
  const dialog = drawer(page, 'Tidy the README')
  const final = dialog.getByRole('log').locator('.cc-msg--final')
  await expect(final).toContainText("Claude's final message")
  await expect(final).toContainText('Done. I updated the checklist')
  await expect(dialog.getByRole('region', { name: 'Claude is working' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Open in Claude' })).toBeVisible()
})

test('T07.07 tool steps are one line, the log is a log and the session details have no Unlink (AC 4, AC 5)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=t-working`)
  const dialog = drawer(page, 'Wire calendar refresh')
  const log = dialog.getByRole('log')
  await expect(log).toContainText('Edited calendar.ts')
  expect(await log.innerText()).not.toMatch(/tool_use|file_path|[{}]/)
  const session = dialog.getByRole('region', { name: 'Session' })
  await expect(session.getByRole('term')).toHaveText(['Folder', 'Runs in', 'Model', 'Started'])
  await expect(session.getByRole('definition').nth(1)).toHaveText('The background')
  await expect(session.getByRole('definition').nth(2)).toHaveText('sonnet')
  await expect(dialog.getByText(/unlink/i)).toHaveCount(0)
})

test('T07.07 a failed background run shows the line, leaves In progress and clears when started again (AC 7, AC 9)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
  const dialog = drawer(page, 'Fix login copy')
  await startInBackground('Fix login copy #scenario:error')
  await expect(dialog.getByRole('alert')).toHaveText("Couldn't start Claude: The stub was asked to fail (#scenario:error).", { timeout: 3000 })
  await expect.poll(async () => (await taskOf('t-login-copy')).status).toBe('pending')
  expect((await taskOf('t-login-copy')).session!.failed).toMatchObject({ reason: 'The stub was asked to fail (#scenario:error).', exitCode: 1 })
  await expect(dialog.getByRole('button', { name: 'Start in Claude' })).toBeVisible()
  // The board card says nothing about it (BUG-068).
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-task-id="t-login-copy"]')).not.toContainText("Couldn't start")

  await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
  await drawer(page, 'Fix login copy').getByRole('button', { name: 'Start in Claude' }).click()
  await expect.poll(async () => (await taskOf('t-login-copy')).session?.failed).toBeUndefined()
  await expect(drawer(page, 'Fix login copy').getByText(/Couldn't start Claude/)).toHaveCount(0)
})

test('T07.07 a run Juan stopped shows no failure line (AC 8)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
  const dialog = drawer(page, 'Fix login copy')
  await startInBackground('Fix login copy #scenario:slow')
  await dialog.getByRole('button', { name: 'Stop' }).click()
  await expect(dialog.getByText('Stopped by you. The conversation is kept.')).toBeVisible()
  await expect(dialog.getByText(/Couldn't start Claude|stopped with an error/)).toHaveCount(0)
  expect((await taskOf('t-login-copy')).session!.failed).toBeUndefined()
})

test('T07.07 a start that fails at once from More options is announced once, in the dialog (AC 10)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-acme`)
  await page.evaluate(async () =>
    fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: { title: 'Add a report', projectId: 'p-acme' } }) }),
  )
  const report = (await run.state()).tasks.find((t: Task) => t.title === 'Add a report')!
  await page.goto(`${run.url}/projects/p-acme?task=${report.id}`)
  await drawer(page, 'Add a report').getByRole('button', { name: 'More options' }).click()
  const more = page.getByRole('dialog', { name: /Start .*Add a report.* in Claude/ })
  await more.getByRole('button', { name: 'Start in Claude' }).click()
  const reason = "Couldn't start Claude: Acme Portal's folder isn't on this machine any more"
  await expect(more.getByRole('alert')).toHaveText(reason)
  await expect(page.locator('[role="alert"], [role="status"]').filter({ hasText: reason })).toHaveCount(1)
  await expect(page.getByText(reason)).toHaveCount(1)
  await expect(page.locator(`[data-task-id="${report.id}"]`)).not.toContainText("Couldn't start")
})

test('T16.04 Add task with Start ticked and a 20,000-character description starts the session (AC 12)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('A long one')
  await dialog.getByRole('textbox', { name: 'Details' }).fill('x'.repeat(20_000))
  await dialog.getByRole('checkbox', { name: /Start a Claude conversation for this task/ }).check()
  await dialog.getByRole('button', { name: 'Add and start in Claude' }).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  const made = (await run.state()).tasks.find((t: Task) => t.title === 'A long one')!
  expect(made.session).toMatchObject({ kind: 'app' })
})

test('T16.04 a start from the Add task checkbox that the server refuses is one toast, and the task stays Pending (CR16.04-04)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground`)
  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Too long')
  // Over title + 2 + 20,000: the first message is refused, whatever the cause of a refusal would be.
  await dialog.getByRole('textbox', { name: 'Details' }).fill('x'.repeat(20_300))
  await dialog.getByRole('checkbox', { name: /Start a Claude conversation for this task/ }).check()
  await dialog.getByRole('button', { name: 'Add and start in Claude' }).click()
  const reason = page.getByText(/The first message must be text of up to 20202 characters/)
  await expect(reason).toHaveCount(1)
  await expect(page.locator('[role="alert"], [role="status"]').filter({ hasText: /first message must be text/ })).toHaveCount(1)
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  const made = (await run.state()).tasks.find((t: Task) => t.title === 'Too long')!
  expect(made).toMatchObject({ status: 'pending' })
  expect(made.session).toBeUndefined()
})

test('T13.08 failure line after a manual move to In review (AC 1, AC 2)', async ({ page }) => {
  await serve()
  await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
  const dialog = drawer(page, 'Fix login copy')
  await startInBackground('Fix login copy #scenario:error-midway')
  const reason = 'The stub failed after working (#scenario:error-midway).'
  await expect(dialog.getByRole('alert')).toHaveText(`Claude stopped with an error: ${reason} Respond to continue.`, { timeout: 5000 })
  await expect.poll(async () => (await taskOf('t-login-copy')).status).toBe('waiting')

  for (const [value, name] of [['review', 'In review'], ['done', 'Done']] as const) {
    await dialog.getByLabel('Move to').selectOption(value)
    await expect(dialog.locator('.cc-drawer__eyebrow .cc-badge')).toHaveText(name)
    const line = dialog.getByRole('alert').filter({ hasText: 'Claude stopped with an error' })
    await expect(line).toHaveText(`Claude stopped with an error: ${reason.replace(/\.$/, '')}.`)
    await expect(dialog.getByText(/Couldn't start Claude|Respond to continue/)).toHaveCount(0)
  }
  // The failure record stays after a manual move (Q-004).
  expect((await taskOf('t-login-copy')).session!.failed).toMatchObject({ reason })
})

test('T13.10 a drawer reply goes In progress then In review with no Waiting in between (AC 1, AC 2)', async ({ page }) => {
  await serve({ CC_STUB_RESUME_DELAY_MS: '7000' })
  await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
  const dialog = drawer(page, 'Fix login copy')
  await startInBackground('Fix login copy #scenario:needs-input')
  await expect.poll(async () => (await taskOf('t-login-copy')).status, { timeout: 15_000 }).toBe('waiting')
  // The question toast counts the tasks waiting (the default store has others): a bounce back to Waiting would raise the number.
  const toast = page.getByText(/Claude needs (an answer|answers in \d+ tasks)/)
  const asking = async () => (await toast.count()) === 0 ? 0 : Number(/(\d+) tasks/.exec((await toast.first().textContent()) ?? '')?.[1] ?? 1)
  await expect.poll(asking).toBeGreaterThan(0)
  const before = await asking()

  await dialog.getByRole('textbox', { name: 'Your answer' }).fill('Use the first one')
  await dialog.getByRole('button', { name: 'Send reply' }).click()
  // The reply is saved a moment after Send, once the resumed run has shown it did not fail at once.
  await expect.poll(async () => (await taskOf('t-login-copy')).status).toBe('progress')
  const seen: string[] = []
  for (let i = 0; i < 40 && seen.at(-1) !== 'review'; i++) {
    seen.push((await taskOf('t-login-copy')).status)
    await page.waitForTimeout(500)
  }
  expect(seen.at(-1)).toBe('review')
  expect(seen).not.toContain('waiting')
  const { history, session } = await taskOf('t-login-copy')
  expect(history.filter((h: { text: string }) => h.text === 'Moved to Waiting for you by Claude')).toHaveLength(1)
  expect(history.at(-1)).toMatchObject({ text: 'Moved to In review by Claude' })
  expect(session).not.toHaveProperty('repliedAt')
  expect(await asking()).toBeLessThan(before)
})
