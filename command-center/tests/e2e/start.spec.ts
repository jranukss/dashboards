import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { realPageAxe } from './axe.ts'
import { expect, test } from '@playwright/test'
import type { APIRequestContext, Locator, Page } from '@playwright/test'
import type { ClaudeSession, Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, projectDirName, transcriptWriter, workLines } from '../fixtures/claude-lines.mjs'
import { readyForAxe } from './ready-for-axe.ts'

// Start in Claude (T16.04) on the `default` store with the fake SDK (R-Q-3): it makes a session the app runs and opens its page. Every test
// starts its own server, because starting writes to the store. The desktop launch (T07.04) stays until E18; its states are made through the
// old route, since nothing in the UI starts one any more, and the opener log stands in for the OS.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const TITLE = 'Write onboarding checklist'
const PENDING_LINE = 'Opened in Claude desktop · confirm the folder and press send'
const STALLED_LINE = 'Not started yet? Press send in Claude desktop, or try again.'
const OPENING = 'Opening Claude desktop with this task. Press send there.'
const FOLDER_GONE = "Acme Portal's folder isn't on this machine any more"

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const card = (where: Locator | Page, title: string) => where.locator('.cc-task', { hasText: title })
const titles = (where: Locator) => where.locator('.cc-task__titletext').allTextContents()
const startButton = (page: Page, title = TITLE) => page.getByRole('button', { name: `Start in Claude: ${title}` })
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const opened = () => readFileSync(run.openerLog(), 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { target: string }).target)
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const sessionsOf = async (taskId: string) => (await run.state()).sessions.filter((s: ClaudeSession) => s.owner.kind === 'task' && s.owner.taskId === taskId)
/** A path the fixture server printed at start, by its label. */
const where = (label: string) => new RegExp(`${label}\\s+(.+)`).exec(run.out())![1].trim()

async function open(page: Page, route = '/projects/p-playground') {
  await page.goto(`${run.url}${route}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/** What the first message of a session says, as the server keeps it. */
async function firstMessage(request: APIRequestContext, sessionId: string) {
  const got = await request.get(`${run.url}/api/sessions/${sessionId}/history`, { headers: { origin: run.url } })
  const items = ((await got.json()) as { items: { kind: string; text?: string }[] }).items
  return items.find((i) => i.kind === 'you')?.text
}

async function addTask(page: Page, payload: Record<string, unknown>) {
  await page.evaluate(
    async (body) => fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: body }) }),
    payload,
  )
}

/** The old route: a desktop launch for the task, which nothing in the UI makes now. */
async function launchDesktop(request: APIRequestContext, taskId: string) {
  const made = await request.post(`${run.url}/api/claude/start`, { headers: { origin: run.url }, data: { taskId, mode: 'desktop' } })
  expect(made.status()).toBe(200)
}

/** What Claude desktop leaves behind when Juan presses send: its record, and the transcript it points at. */
function sendInDesktop(id: string, number: number, prompt: string) {
  const folder = where('Sandbox project')
  const records = path.join(where('Desktop app data \\(CC_CLAUDE_DESKTOP\\)'), 'claude-code-sessions', 'a1', 'o1')
  const transcripts = path.join(where('Claude home \\(CC_CLAUDE_HOME\\)'), 'projects', projectDirName(folder))
  mkdirSync(transcripts, { recursive: true })
  const w = transcriptWriter({ sessionId: id, cwd: folder, entrypoint: 'claude-desktop' })
  appendLines(path.join(transcripts, `${id}.jsonl`), [w.user(prompt), ...workLines(w, folder), w.toolUse('Grep', { pattern: 'checklist', path: folder })])
  const desktopId = `local_${number.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`
  writeFileSync(path.join(records, `${desktopId}.json`), JSON.stringify({ sessionId: desktopId, cliSessionId: id, cwd: folder, createdAt: Date.now(), title: 'Started in desktop' }))
  // A folder's listing is cached by its modified time, which Windows can leave unchanged for a moment.
  const bumped = new Date(Date.now() + 2000)
  utimesSync(records, bumped, bumped)
}

test('T16.04 Start in Claude starts an app session and opens the page (AC 1)', async ({ page, request }) => {
  await open(page)
  await expect(startButton(page)).toHaveCount(1)
  await startButton(page).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  await expect(composer(page)).toBeFocused()

  const task = await taskOf('t-onboarding')
  expect(task.session).toMatchObject({ kind: 'app', folder: where('Sandbox project') })
  const made = await sessionsOf('t-onboarding')
  expect(made).toHaveLength(1)
  expect(made[0]).toMatchObject({ cwd: where('Sandbox project'), permissionMode: 'acceptEdits', view: 'chat' })
  expect(page.url()).toContain(made[0]!.id)
  // The title, a blank line and the details: Juan's first message.
  expect(await firstMessage(request, made[0]!.id)).toBe(`${TITLE}\n\n${task.details.trim()}`)
  await expect(page.getByText(TITLE).first()).toBeVisible()
  expect(opened()).toEqual([])

  await open(page)
  const progress = lane(page, /^(In progress|In review)/)
  await expect(card(progress, TITLE)).toBeVisible()
  await expect(lane(page, /^Pending/)).not.toContainText(TITLE)
})

test('T16.04 the card is at the top of In progress while Claude works, and offers Open conversation, never Start again (AC 1)', async ({ page, request }) => {
  await open(page)
  // A slow turn keeps the card In progress.
  const started = await request.post(`${run.url}/api/sessions`, {
    headers: { origin: run.url },
    data: { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: `${TITLE} #scenario:slow`, permissionMode: 'acceptEdits', view: 'chat' },
  })
  expect(started.status()).toBe(201)
  const id = ((await started.json()) as { sessionId: string }).sessionId
  const progress = lane(page, /^In progress/)
  await expect.poll(async () => (await titles(progress))[0]).toBe(TITLE)
  const moved = card(progress, TITLE)
  await expect(moved.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(0)
  await moved.getByRole('button', { name: `Open conversation: ${TITLE}` }).click()
  await expect(page).toHaveURL(new RegExp(`/sessions/${id}$`))
})

test('T16.04 More options with Plan and a model starts with that prompt, and the page shows them (AC 4)', async ({ page, request }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'More options' }).click()
  const dialog = page.getByRole('dialog', { name: /^Start “Fix login copy” in Claude$/ })
  await expect(dialog.getByRole('radio', { name: 'Accept edits' })).toBeChecked()
  await expect(dialog.getByRole('radiogroup', { name: 'Permissions' }).getByRole('radio')).toHaveText(['Ask', 'Accept edits', 'Auto', 'Plan'])
  await dialog.getByRole('textbox', { name: 'Prompt' }).fill('Say hello to the login screen')
  await dialog.getByRole('radio', { name: 'Plan' }).click()
  await dialog.getByRole('combobox', { name: 'Model' }).selectOption('haiku')
  await dialog.getByRole('button', { name: 'Start in Claude' }).click()

  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  await expect(page.getByRole('button', { name: 'Plan, permission mode' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Haiku, model' })).toBeVisible()
  const made = (await sessionsOf('t-login-copy'))[0]!
  expect(made).toMatchObject({ permissionMode: 'plan', model: 'haiku' })
  expect(await firstMessage(request, made.id)).toBe('Say hello to the login screen')
})

test('T16.04 More options reopened shows the defaults again, nothing remembered (AC 6)', async ({ page }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'More options' }).click()
  const dialog = page.getByRole('dialog', { name: /^Start “Fix login copy” in Claude$/ })
  await dialog.getByRole('radio', { name: 'Plan' }).click()
  await dialog.getByRole('radio', { name: "Don't open" }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: 'More options' })).toBeFocused()
  await drawer.getByRole('button', { name: 'More options' }).click()
  await expect(dialog.getByRole('radio', { name: 'Accept edits' })).toBeChecked()
  await expect(dialog.getByRole('radio', { name: 'Chat' })).toBeChecked()
  await expect(dialog.getByRole('radio', { name: 'Terminal' })).toBeDisabled()
  await expect(dialog.getByRole('textbox', { name: 'Prompt' })).toBeFocused()
})

test("T16.04 Don't open shows the toast with Open, the drawer stays and the card follows Claude (AC 5)", async ({ page }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'More options' }).click()
  const dialog = page.getByRole('dialog', { name: /^Start “Fix login copy” in Claude$/ })
  await dialog.getByRole('radio', { name: "Don't open" }).click()
  // A slow turn: the "finished" toast of a quick one would replace this one.
  await dialog.getByRole('textbox', { name: 'Prompt' }).fill('Fix login copy #scenario:slow')
  await dialog.getByRole('button', { name: 'Start in Claude' }).click()
  const toast = page.locator('.cc-toast-region')
  await expect(toast).toContainText('Claude started on “Fix login copy”.')
  await expect(page).toHaveURL(/task=t-login-copy/)
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Open conversation' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Start in Claude' })).toHaveCount(0)
  await toast.getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
})

test("T16.04 after Don't open focus stays inside the drawer, and Escape closes it (QA16.04-01)", async ({ page }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'More options' }).click()
  const dialog = page.getByRole('dialog', { name: /^Start “Fix login copy” in Claude$/ })
  await dialog.getByRole('radio', { name: "Don't open" }).click()
  await dialog.getByRole('button', { name: 'Start in Claude' }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: 'Open conversation' }).first()).toBeVisible()
  await expect.poll(() => drawer.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  // The next Tab stays in the drawer, and Escape closes it.
  await page.keyboard.press('Tab')
  expect(await drawer.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
})

test('T16.04 a project whose folder is gone starts nothing and says why with Change folder (AC 7)', async ({ page }) => {
  const before = (await run.state()).sessions.length
  await open(page, '/projects/p-acme')
  await addTask(page, { title: 'Add a report', projectId: 'p-acme' })
  await startButton(page, 'Add a report').click()
  const toast = page.locator('.cc-toast-region')
  await expect(toast).toContainText(`Couldn't start Claude: ${FOLDER_GONE}`)
  await expect(card(lane(page, /^Pending/), 'Add a report')).not.toContainText("Couldn't start")
  await expect(lane(page, /^In progress/)).not.toContainText('Add a report')
  expect((await run.state()).sessions.filter((s: ClaudeSession) => s.cwd.includes('acme'))).toEqual([])
  expect(opened()).toEqual([])
  await toast.getByRole('button', { name: 'Change folder' }).click()
  await expect(page).toHaveURL(/\/projects\/p-acme\/context$/)

  // In the drawer the reason shows under the dashed card, with the button.
  await page.goto(`${run.url}/projects/p-acme?task=${(await run.state()).tasks.find((t: Task) => t.title === 'Add a report')!.id}`)
  const drawer = page.getByRole('dialog', { name: 'Add a report' })
  await drawer.getByRole('button', { name: 'Start in Claude' }).click()
  await expect(drawer.getByRole('alert')).toContainText(`Couldn't start Claude: ${FOLDER_GONE}`)
  await expect(drawer.getByRole('button', { name: 'Change folder' })).toBeVisible()
  expect((await run.state()).sessions).toHaveLength(before)
})

test('T16.04 a double click on Start in Claude starts one session (AC 8)', async ({ page }) => {
  await open(page)
  await startButton(page).dblclick()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  await expect.poll(async () => (await sessionsOf('t-onboarding')).length).toBe(1)
  await page.waitForTimeout(500)
  expect(await sessionsOf('t-onboarding')).toHaveLength(1)
})

test('T16.04 Add task with Start ticked creates the task and opens its session page with the prompt (AC 9)', async ({ page, request }) => {
  await open(page)
  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  const box = dialog.getByRole('checkbox', { name: /Start a Claude conversation for this task/ })
  await expect(box).toHaveAccessibleDescription(/^Starts Claude in the .*Fixture Playground Project folder\.$/)
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Add a divide function & test it #1')
  await box.check()
  await dialog.getByRole('button', { name: 'Add and start in Claude' }).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  const made = (await run.state()).tasks.find((t: Task) => t.title === 'Add a divide function & test it #1')!
  const session = (await sessionsOf(made.id))[0]!
  expect(page.url()).toContain(session.id)
  expect(await firstMessage(request, session.id)).toBe('Add a divide function & test it #1')

  // The checkbox is off for a missing folder, and not there for a general task.
  await open(page)
  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const acme = page.getByRole('dialog', { name: 'Add task' })
  await acme.getByRole('combobox', { name: 'Project' }).selectOption({ label: 'Acme Portal' })
  const gone = acme.getByRole('checkbox', { name: /Start a Claude conversation for this task/ })
  await expect(gone).toBeDisabled()
  await expect(gone).toHaveAccessibleDescription("This project's folder isn't on this machine any more.")
  await acme.getByRole('combobox', { name: 'Project' }).selectOption({ label: 'No project (general)' })
  await expect(acme.getByRole('checkbox')).toHaveCount(0)
})

test('T16.04 the command bar starts a task in Claude, or opens the conversation it already has (AC 10)', async ({ page }) => {
  await open(page)
  const sentence = `start Fix login copy in Claude #reply:${JSON.stringify({ action: 'start_in_claude', taskIds: ['t-login-copy'] })}`
  const ask = async () => {
    await page.keyboard.press('Control+k')
    const field = page.getByLabel('Tell Claude what to do')
    await field.fill(sentence)
    await field.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Command bar' }).getByText('Claude understood')).toBeVisible()
    await field.press('Enter')
  }
  await ask()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  expect(await sessionsOf('t-login-copy')).toHaveLength(1)
  const first = page.url()
  await open(page)
  await ask()
  await expect(page).toHaveURL(first)
  expect(await sessionsOf('t-login-copy')).toHaveLength(1)
})

test('T16.04 a general task has no Start in Claude and no More options (AC 11)', async ({ page }) => {
  await open(page, '/general?task=t-kevin')
  const drawer = page.getByRole('dialog', { name: /Give Kevin feedback/ })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('button', { name: /Start in Claude|More options/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(0)
})

test('T16.04 a task with a 20,000-character description starts, and Claude gets all of it (AC 12)', async ({ page, request }) => {
  await open(page)
  const title = 'Long one'
  const description = 'x'.repeat(20_000)
  await addTask(page, { title, details: description, projectId: 'p-playground' })
  await expect.poll(async () => (await run.state()).tasks.some((t: Task) => t.title === title)).toBe(true)
  await page.goto(`${run.url}/projects/p-playground`)
  await startButton(page, title).click()
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  const long = (await run.state()).tasks.find((t: Task) => t.title === title)!
  const session = (await sessionsOf(long.id))[0]!
  const text = await firstMessage(request, session.id)
  expect(text).toHaveLength(title.length + 2 + 20_000)
  expect(text).toBe(`${title}\n\n${description}`)
})

test('T16.04 Enter on Start in Claude on a card opens the page with focus in the composer; a refused start leaves focus on its button', async ({ page }) => {
  await open(page)
  await startButton(page, 'Renew the staging certificate').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  await expect(composer(page)).toBeFocused()

  await open(page, '/projects/p-acme')
  await addTask(page, { title: 'Add a report', projectId: 'p-acme' })
  await startButton(page, 'Add a report').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/^Couldn't start Claude: /)).toBeVisible()
  await expect(startButton(page, 'Add a report')).toBeFocused()
})

test('T16.04 Space on Start in Claude in the drawer opens the page with focus in the composer', async ({ page }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'Start in Claude' }).focus()
  await page.keyboard.press('Space')
  await expect(page).toHaveURL(/\/sessions\/[\w-]+$/)
  await expect(composer(page)).toBeFocused()
})

test('T07.04 a general task and a Done task without a conversation have no Start in Claude (AC 6)', async ({ page }) => {
  await open(page, '/general')
  await expect(page.getByRole('region', { name: /^Pending/ })).toContainText('Give Kevin feedback')
  await expect(page.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(0)

  await open(page)
  await expect(startButton(page)).toBeVisible()
  const done = lane(page, /^Done/)
  await expect(card(done, 'Draft the release notes')).toBeVisible()
  await expect(done.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(0)

  await page.goto(`${run.url}/projects/p-playground?task=t-done-today`)
  const doneDrawer = page.getByRole('dialog', { name: 'Draft the release notes' })
  await expect(doneDrawer).toBeVisible()
  await expect(doneDrawer.getByRole('button', { name: /Start in Claude/ })).toHaveCount(0)
})

// The desktop launch stays until E18 (T18.03): a launch that exists is still shown and still can be retried or cancelled.
test('T07.04 a launch moves the card to In progress with no button (AC 1)', async ({ page, request }) => {
  await launchDesktop(request, 't-onboarding')
  await open(page)
  expect(opened()).toHaveLength(1)
  const link = new URL(opened()[0]!)
  expect(`${link.protocol}//${link.hostname}${link.pathname}`).toBe('claude://code/new')
  const progress = lane(page, /^In progress/)
  expect((await titles(progress))[0]).toBe(TITLE)
  const waiting = card(progress, TITLE)
  await expect(waiting).toContainText(PENDING_LINE)
  await expect(waiting.getByRole('button', { name: /^(Start in Claude|Try again)/ })).toHaveCount(0)
  expect(await taskOf('t-onboarding')).toMatchObject({ status: 'progress', session: { kind: 'desktop', launch: { at: expect.any(Number) } } })
})

test('T07.04 a desktop record that appears for that folder links within 3 s, and both ids are stored (AC 2)', async ({ page, request }) => {
  await launchDesktop(request, 't-onboarding')
  await open(page)
  await expect(card(lane(page, /^In progress/), TITLE)).toContainText(PENDING_LINE)
  const prompt = new URL(opened()[0]!).searchParams.get('q')!
  sendInDesktop('fx-started-1', 0xa1, prompt)

  const linked = card(lane(page, /^In progress/), TITLE)
  await expect(linked.getByRole('button', { name: `Open conversation: ${TITLE}` })).toBeVisible({ timeout: 6000 })
  await expect(linked.getByText('Claude', { exact: true })).toBeVisible()
  await expect(linked).toContainText('Searching for checklist')
  await expect(linked).not.toContainText(PENDING_LINE)
  const session = (await taskOf('t-onboarding')).session!
  expect(session).toMatchObject({ cliSessionId: 'fx-started-1', desktopSessionId: expect.stringMatching(/^local_/) })
  expect(session.launch).toBeUndefined()
})

test('T07.04 with no record the card stays In progress, offers Try again after 2 minutes, and Try again opens the same link (AC 3)', async ({ page, request }) => {
  await launchDesktop(request, 't-onboarding')
  await page.clock.install()
  await open(page)
  const waiting = card(lane(page, /^In progress/), TITLE)
  await expect(waiting).toContainText(PENDING_LINE)
  await page.clock.fastForward('01:50')
  await expect(waiting).toContainText(PENDING_LINE)
  await expect(waiting.getByRole('button', { name: /^Try again/ })).toHaveCount(0)

  await page.clock.fastForward('00:15')
  await expect(waiting).toContainText(STALLED_LINE)
  await page.clock.fastForward('02:00:00')
  await expect(waiting.getByRole('button', { name: `Try again: ${TITLE}` })).toBeVisible()
  await expect(waiting.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(0)
  expect((await taskOf('t-onboarding')).status).toBe('progress')

  await waiting.getByRole('button', { name: `Try again: ${TITLE}` }).click()
  await expect.poll(opened).toHaveLength(2)
  expect(opened()[1]).toBe(opened()[0])
  await expect(page.getByText(OPENING, { exact: true })).toBeVisible()
  expect((await taskOf('t-onboarding')).session!.launch).toBeDefined()
})

test('T07.04 @drag a launch-pending card dragged to Pending cancels the launch, and a record that appears later is not linked to it (AC 4)', async ({ page, request }) => {
  await launchDesktop(request, 't-onboarding')
  await open(page)
  const waiting = card(lane(page, /^In progress/), TITLE)
  await expect(waiting).toContainText(PENDING_LINE)
  const prompt = new URL(opened()[0]!).searchParams.get('q')!

  const from = (await waiting.boundingBox())!
  const to = (await card(lane(page, /^Pending/), 'Fix login copy').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 6, { steps: 30 })
  await page.mouse.up()

  const back = card(lane(page, /^Pending/), TITLE)
  await expect(back.getByRole('button', { name: `Start in Claude: ${TITLE}` })).toBeVisible()
  await expect(back).not.toContainText(PENDING_LINE)
  await expect.poll(async () => (await taskOf('t-onboarding')).session).toBeUndefined()

  sendInDesktop('fx-late-1', 0xa2, prompt)
  // Two polls of the follower later it would have been linked, if the launch had survived.
  await page.waitForTimeout(7000)
  expect(await taskOf('t-onboarding')).toMatchObject({ status: 'pending' })
  expect((await taskOf('t-onboarding')).session).toBeUndefined()
  await expect(back.getByRole('button', { name: `Start in Claude: ${TITLE}` })).toBeVisible()
})

test('T07.04 the drawer shows a launch banner with Try again after 2 minutes, and Move to Pending cancels it', async ({ page, request }) => {
  await launchDesktop(request, 't-onboarding')
  await page.clock.install()
  await open(page, '/projects/p-playground?task=t-onboarding')
  const drawer = page.getByRole('dialog', { name: TITLE })
  await expect(drawer.getByText(PENDING_LINE)).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Start in Claude' })).toHaveCount(0)

  await page.clock.fastForward('02:10')
  await expect(drawer.getByText(/^Opened in Claude desktop \d+ min ago\.$/)).toBeVisible()
  await expect(drawer.getByText(/Not started yet\? Press send in Claude desktop, or try again\. Moving this task out of In progress cancels it\./)).toBeVisible()
  await drawer.getByRole('button', { name: 'Try again' }).click()
  await expect.poll(opened).toHaveLength(2)

  // Moving the task out of In progress with Move to cancels the launch (Q-043): the dashed card is back.
  await drawer.getByRole('combobox', { name: 'Move to' }).selectOption('pending')
  await expect(drawer.getByRole('button', { name: 'Start in Claude' })).toBeVisible()
  await expect(drawer.getByText(PENDING_LINE)).toHaveCount(0)
  expect((await taskOf('t-onboarding')).session).toBeUndefined()
})

// The states a card and the drawer can be in, in both themes.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T07.04 a11y the board with a pending, a stalled and a failed start, and the drawer banner, in ${colorScheme}, has no axe violations`, async ({ page, request }) => {
    await launchDesktop(request, 't-onboarding')
    await page.clock.install()
    await readyForAxe(page, colorScheme, () => open(page))
    await expect(card(lane(page, /^In progress/), TITLE)).toContainText(PENDING_LINE)
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-pending-${colorScheme}.png` })
    await page.clock.fastForward('03:00')
    await expect(card(lane(page, /^In progress/), TITLE)).toContainText(STALLED_LINE)
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-try-again-${colorScheme}.png` })

    await page.goto(`${run.url}/projects/p-playground?task=t-onboarding`)
    await expect(page.getByRole('dialog', { name: TITLE }).getByRole('button', { name: 'Try again' })).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-drawer-try-again-${colorScheme}.png` })

    await open(page, '/projects/p-acme')
    await addTask(page, { title: 'Add a report', projectId: 'p-acme' })
    await startButton(page, 'Add a report').click()
    await expect(page.getByText(/^Couldn't start Claude: /)).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-error-${colorScheme}.png` })
  })
}
