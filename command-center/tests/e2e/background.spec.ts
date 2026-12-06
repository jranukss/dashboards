import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ClaudeSession, Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, findTranscript, lastEntry, REPLIES, transcriptWriter } from '../fixtures/claude-lines.mjs'

// T18.01: a background run is an app session Juan is not looking at (TQ-013 A), on the `default` store with the fake SDK. Don't open starts it
// with the chat closed, a permission request comes back as a card, Stop works from every surface, and a v1 run still followed at start
// becomes a session Juan continues in chat. Every test starts its own server, because starting a session writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const ID = 't-login-copy'
const TITLE = 'Fix login copy'

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const sessionOf = async (id: string) => (await run.state()).sessions.find((s: ClaudeSession) => s.id === id)!
const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const drawerOf = (page: Page, name = TITLE) => page.getByRole('dialog', { name, exact: true })
const log = (page: Page) => page.getByRole('log', { name: 'Session messages' })
const claudeHome = () => /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim()

/** Don't open from the drawer's More options, with `prompt` as the first message. */
async function startInBackground(page: Page, prompt: string) {
  await page.goto(`${run.url}/projects/p-playground?task=${ID}`)
  const drawer = drawerOf(page)
  await drawer.getByRole('button', { name: 'More options' }).click()
  const dialog = page.getByRole('dialog', { name: `Start “${TITLE}” in Claude` })
  await dialog.getByRole('radio', { name: "Don't open" }).click()
  await dialog.getByRole('textbox', { name: 'Prompt' }).fill(prompt)
  await dialog.getByRole('button', { name: 'Start in Claude' }).click()
  await expect(page.locator('.cc-toast-region')).toContainText(`Claude started on “${TITLE}”.`)
  return drawer
}

test("T18.01 Don't open starts a session and the card follows it (AC 1)", async ({ page }) => {
  const drawer = await startInBackground(page, `${TITLE} #scenario:slow`)
  // The chat stays closed: the page is still the board, with the drawer.
  await expect(page).toHaveURL(/\/projects\/p-playground\?task=t-login-copy$/)
  await expect(drawer.getByRole('region', { name: 'Claude is working' })).toBeVisible()
  const task = await taskOf(ID)
  expect(task.status).toBe('progress')
  expect(task.session).toMatchObject({ kind: 'app', appSessionId: expect.any(String) })
  const session = await sessionOf(task.session!.appSessionId!)
  expect(session).toMatchObject({ owner: { kind: 'task', taskId: ID }, view: 'chat', permissionMode: 'acceptEdits', cwd: task.session!.folder })
  expect(task.session).not.toHaveProperty('pid')
  await page.keyboard.press('Escape')
  await expect(lane(page, /^In progress/).getByText(TITLE)).toBeVisible()
})

test("T18.01 a permission request from a session Don't open started goes to Waiting for you, and Respond focuses the oldest card's heading (AC 2)", async ({ page }) => {
  await startInBackground(page, `${TITLE} #scenario:permission`)
  await page.keyboard.press('Escape')
  const waiting = lane(page, /^Waiting for you/)
  await expect(waiting.getByText(TITLE)).toBeVisible({ timeout: 15_000 })
  await expect(waiting.getByText('Run `npm test`?')).toBeVisible()
  expect((await taskOf(ID)).session).toMatchObject({ question: 'Run `npm test`?' })

  await waiting.locator(`[data-task-id="${ID}"]`).getByRole('button', { name: /^Respond/ }).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  const heading = page.locator('.cc-session__dock').getByRole('heading', { name: 'Claude wants to run a command' })
  await expect(heading).toBeFocused()
  // Focus is on the heading, not on Allow once: Enter approves nothing.
  await expect(page.getByRole('button', { name: 'Allow once' })).not.toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading).toBeVisible()
})

test('T18.01 a v1 run followed at start becomes a session Juan continues in chat when it ends (AC 3)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  const working = page.locator('[data-task-id="t-working"]')
  await expect(lane(page, /^In progress/).locator('[data-task-id="t-working"]')).toBeVisible()
  expect((await taskOf('t-working')).session).toMatchObject({ kind: 'background', cliSessionId: 'fx-working' })

  const file = findTranscript(claudeHome(), 'fx-working')!
  const last = lastEntry(file)!
  const w = transcriptWriter({ sessionId: last.sessionId!, cwd: last.cwd as string, entrypoint: last.entrypoint as 'sdk-cli', parentUuid: last.uuid })
  appendLines(file, [w.text(REPLIES.finish)])
  await expect(lane(page, /^In review/).locator('[data-task-id="t-working"]')).toBeVisible({ timeout: 15_000 })

  await working.click()
  const drawer = drawerOf(page, 'Wire calendar refresh')
  await drawer.getByRole('button', { name: 'Open conversation' }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/s-t-working`)
  await expect(log(page)).toContainText('I will look at how the calendar is loaded first.')
  await expect(log(page)).toContainText(REPLIES.finish)
  const task = await taskOf('t-working')
  expect(task.status).toBe('review')
  expect(task.session).toMatchObject({ kind: 'app', appSessionId: 's-t-working', cliSessionId: 'fx-working', finalText: REPLIES.finish })
  expect(await sessionOf('s-t-working')).toMatchObject({ claudeSessionId: 'fx-working', owner: { kind: 'task', taskId: 't-working' }, view: 'chat' })

  // The next message resumes that conversation in chat.
  const sent = await fetch(`${run.url}/api/sessions/s-t-working/send`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ text: 'And the tests? #scenario:slow' }) })
  expect(sent.status).toBe(200)
  await expect.poll(async () => (await taskOf('t-working')).status).toBe('progress')
  await fetch(`${run.url}/api/sessions/s-t-working/interrupt`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: '{}' })
})

test('T18.01 a v1 conversation that waits keeps its v1 state and Respond continues it in chat (AC 3)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  const card = lane(page, /^Waiting for you/).locator('[data-task-id="t-needs-input"]')
  await expect(card).toContainText('Choose a retry policy')
  await card.getByRole('button', { name: /^Respond/ }).click()
  await drawerOf(page, 'Choose a retry policy').getByRole('button', { name: 'Respond' }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/s-t-needs-input`)
  await expect(log(page)).toContainText('The retry policy is not written down anywhere')
})

test('T18.01 AC 4: Stop in the drawer ends the turn and the task waits with "Stopped by you"', async ({ page }) => {
  const drawer = await startInBackground(page, `${TITLE} #scenario:slow`)
  await drawer.getByRole('button', { name: 'Stop' }).click()
  await expect(drawer.getByText('Stopped by you. The conversation is kept.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(lane(page, /^Waiting for you/).locator(`[data-task-id="${ID}"]`)).toBeVisible()
  const task = await taskOf(ID)
  expect(task).toMatchObject({ status: 'waiting', session: { stopped: { by: 'you' } } })
  expect(task.history.at(-1)).toMatchObject({ status: 'waiting', text: 'Stopped by you' })
})

for (const surface of ['composer', 'header menu'] as const) {
  test(`T18.01 AC 4a: Stop from the session page's ${surface} puts the task in Waiting for you, with a History row and no working banner (BUG-100)`, async ({ page }) => {
    await startInBackground(page, `${TITLE} #scenario:slow`)
    const { appSessionId } = (await taskOf(ID)).session!
    await page.goto(`${run.url}/sessions/${appSessionId}`)
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    if (surface === 'composer') await page.getByRole('button', { name: 'Stop' }).click()
    else {
      await page.getByRole('button', { name: 'Session options' }).click()
      await page.getByRole('menuitem', { name: /Stop/ }).click()
    }
    await expect.poll(async () => (await taskOf(ID)).status, { timeout: 15_000 }).toBe('waiting')
    const task = await taskOf(ID)
    expect(task.session).toMatchObject({ kind: 'app', stopped: { by: 'you' } })
    expect(task.history.at(-1)).toMatchObject({ status: 'waiting', text: 'Stopped by you' })

    await page.goto(`${run.url}/projects/p-playground?task=${ID}`)
    const drawer = drawerOf(page)
    await expect(drawer.getByText('Stopped by you', { exact: true })).toBeVisible()
    await expect(drawer.getByText(/working.*in the background/)).toHaveCount(0)
    await expect(drawer.getByRole('region', { name: /Claude is working|Background run/ })).toHaveCount(0)
    await expect(drawer.getByRole('button', { name: 'Open a copy in Claude' })).toHaveCount(0)
    await expect(drawer.getByRole('button', { name: 'Open conversation' })).toBeVisible()
  })
}
