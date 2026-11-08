import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, projectDirName, transcriptWriter, workLines } from '../fixtures/claude-lines.mjs'
import { readyForAxe } from './ready-for-axe.ts'

// Start in Claude (T07.04) on the `default` store with the opener log standing in for the OS (R-Q-3). Every test starts its own
// server, because starting writes to the store. The desktop app is played by the test: it writes the record and transcript it would.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const TITLE = 'Write onboarding checklist'
const PENDING_LINE = 'Opened in Claude desktop · confirm the folder and press send'
const STALLED_LINE = 'Not started yet? Press send in Claude desktop, or try again.'
const OPENING = 'Opening Claude desktop with this task. Press send there.'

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
const opened = () => readFileSync(run.openerLog(), 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { target: string }).target)
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
/** A path the fixture server printed at start, by its label. */
const where = (label: string) => new RegExp(`${label}\\s+(.+)`).exec(run.out())![1].trim()

async function open(page: Page, route = '/projects/p-playground') {
  await page.goto(`${run.url}${route}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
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

test('T07.04 Start in Claude opens code/new with the prompt, and the card waits in In progress with no button (AC 1)', async ({ page }) => {
  await open(page)
  const onboarding = card(lane(page, /^Pending/), TITLE)
  await expect(onboarding.getByRole('button', { name: /^Start in Claude/ })).toHaveCount(1)
  await startButton(page).click()
  await expect(page.getByText(OPENING, { exact: true })).toBeVisible()

  const links = opened()
  expect(links).toHaveLength(1)
  const link = new URL(links[0]!)
  expect(`${link.protocol}//${link.hostname}${link.pathname}`).toBe('claude://code/new')
  const details = (await taskOf('t-onboarding')).details
  expect(link.searchParams.get('q')).toBe(`${TITLE}\n\n${details.trim()}`)
  expect(link.searchParams.get('folder')).toBe(where('Sandbox project'))
  expect(links[0]).toContain(`q=Write%20onboarding%20checklist%0A%0A`)

  const progress = lane(page, /^In progress/)
  expect((await titles(progress))[0]).toBe(TITLE)
  const waiting = card(progress, TITLE)
  await expect(waiting).toContainText(PENDING_LINE)
  await expect(waiting.getByRole('button', { name: /^(Start in Claude|Try again)/ })).toHaveCount(0)
  await expect(lane(page, /^Pending/)).not.toContainText(TITLE)
  expect(await taskOf('t-onboarding')).toMatchObject({ status: 'progress', session: { kind: 'desktop', folder: where('Sandbox project'), launch: { at: expect.any(Number) } } })
})

test('T07.04 a desktop record that appears for that folder links within 3 s, and both ids are stored (AC 2)', async ({ page }) => {
  await open(page)
  await startButton(page).click()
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

test('T07.04 with no record the card stays In progress, offers Try again after 2 minutes, and Try again opens the same link (AC 3)', async ({ page }) => {
  await page.clock.install()
  await open(page)
  await startButton(page).click()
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

test('T07.04 @drag a launch-pending card dragged to Pending cancels the launch, and a record that appears later is not linked to it (AC 4)', async ({ page }) => {
  await open(page)
  await startButton(page).click()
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

test('T07.04 a project whose folder is gone opens no link and says why on the toast and the card (AC 5)', async ({ page }) => {
  await open(page, '/projects/p-acme')
  await page.evaluate(async () =>
    fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: { title: 'Add a report', projectId: 'p-acme' } }) }),
  )
  await startButton(page, 'Add a report').click()
  const reason = "Acme Portal's folder isn't on this machine any more"
  await expect(page.getByText(`Couldn't start Claude: ${reason}`, { exact: true })).toBeVisible()
  await expect(card(lane(page, /^Pending/), 'Add a report')).toContainText(`Couldn't start: ${reason}`)
  expect(opened()).toEqual([])
  await expect(lane(page, /^In progress/)).not.toContainText('Add a report')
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
  await page.goto(`${run.url}/general?task=t-kevin`)
  const generalDrawer = page.getByRole('dialog', { name: /Give Kevin feedback/ })
  await expect(generalDrawer).toBeVisible()
  await expect(generalDrawer.getByRole('button', { name: /Start in Claude/ })).toHaveCount(0)
})

test('T07.04 the drawer starts a task from its dashed card, then shows the launch banner with Try again after 2 minutes', async ({ page }) => {
  await page.clock.install()
  await open(page, '/projects/p-playground?task=t-onboarding')
  const drawer = page.getByRole('dialog', { name: TITLE })
  await expect(drawer.getByText("No Claude conversation yet. Start one and Claude gets this task's title and details; this card then follows it.")).toBeVisible()
  await drawer.getByRole('button', { name: 'Start in Claude' }).click()
  await expect(drawer.getByText(PENDING_LINE)).toBeVisible()
  await expect(drawer.getByRole('button', { name: 'Start in Claude' })).toHaveCount(0)
  expect(opened()).toHaveLength(1)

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

test('T07.04 Add task with the Claude checkbox adds the task and opens Claude; the checkbox is off for a missing folder', async ({ page }) => {
  await open(page)
  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  const box = dialog.getByRole('checkbox', { name: /Start a Claude conversation for this task/ })
  await expect(box).toHaveAccessibleDescription(/^Opens Claude desktop in the .*Fixture Playground Project folder\.$/)
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Add a divide function & test it #1')
  await box.check()
  await dialog.getByRole('button', { name: 'Add and start in Claude' }).click()
  await expect(page.getByText(OPENING, { exact: true })).toBeVisible()
  await expect(card(lane(page, /^In progress/), 'Add a divide function & test it #1')).toContainText(PENDING_LINE)
  expect(new URL(opened()[0]!).searchParams.get('q')).toBe('Add a divide function & test it #1')

  await page.getByRole('main').getByRole('button', { name: 'Add task' }).first().click()
  const acme = page.getByRole('dialog', { name: 'Add task' })
  await acme.getByRole('combobox', { name: 'Project' }).selectOption({ label: 'Acme Portal' })
  const gone = acme.getByRole('checkbox', { name: /Start a Claude conversation for this task/ })
  await expect(gone).toBeDisabled()
  await expect(gone).toHaveAccessibleDescription("This project's folder isn't on this machine any more.")
  await expect(acme.getByRole('button', { name: 'Add task' })).toBeVisible()
  await acme.getByRole('combobox', { name: 'Project' }).selectOption({ label: 'No project (general)' })
  await expect(acme.getByRole('checkbox')).toHaveCount(0)
})

test('T07.04 a prompt with & # and non-ASCII text survives the link, and pressing Start twice quickly opens one link', async ({ page }) => {
  await open(page)
  await page.evaluate(async () =>
    fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: { title: 'Café & crème #1', details: 'Ünïcode: 日本語 & more #2', projectId: 'p-playground' } }) }),
  )
  const button = startButton(page, 'Café & crème #1')
  await button.dblclick()
  await expect.poll(opened).toHaveLength(1)
  const link = new URL(opened()[0]!)
  expect(link.searchParams.get('q')).toBe('Café & crème #1\n\nÜnïcode: 日本語 & more #2')
  expect(link.searchParams.get('folder')).toBe(where('Sandbox project'))
})

const activeTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName)

test('T07.04 QA07.04-01 pressing Enter on Start in Claude on a card leaves focus on its title button, never on BODY', async ({ page }) => {
  await open(page)
  await startButton(page, 'Renew the staging certificate').focus()
  await page.keyboard.press('Enter')
  const moved = card(lane(page, /^In progress/), 'Renew the staging certificate')
  await expect(moved).toContainText(PENDING_LINE)
  await expect(moved.locator('.cc-task__open')).toBeFocused()
  expect(await activeTag(page)).not.toBe('BODY')
  // A start that fails leaves the button, and focus, where they were.
  await open(page, '/projects/p-acme')
  await page.evaluate(async () =>
    fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: { title: 'Add a report', projectId: 'p-acme' } }) }),
  )
  await startButton(page, 'Add a report').focus()
  await page.keyboard.press('Enter')
  await expect(card(lane(page, /^Pending/), 'Add a report')).toContainText("Couldn't start:")
  await expect(startButton(page, 'Add a report')).toBeFocused()
})

test('T07.04 QA07.04-02 pressing Space on Start in Claude in the drawer keeps focus inside it, on the launch banner', async ({ page }) => {
  await open(page, '/projects/p-playground?task=t-login-copy')
  const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
  await drawer.getByRole('button', { name: 'Start in Claude' }).focus()
  await page.keyboard.press('Space')
  const banner = drawer.getByRole('region', { name: 'Claude launch' })
  await expect(banner).toContainText(PENDING_LINE)
  await expect(banner).toBeFocused()
  expect(await activeTag(page)).not.toBe('BODY')
  // The next Tab goes on from the banner, not to Delete task.
  await page.keyboard.press('Tab')
  await expect(drawer.getByRole('button', { name: 'Delete task' })).not.toBeFocused()
  expect(await activeTag(page)).not.toBe('BODY')
})

// The states a card and the drawer can be in, in both themes (T07.04 Verification).
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T07.04 a11y the board with a pending, a stalled and a failed start, and the drawer banner, in ${colorScheme}, has no axe violations`, async ({ page }) => {
    await page.clock.install()
    await readyForAxe(page, colorScheme, () => open(page))
    await startButton(page).click()
    await expect(card(lane(page, /^In progress/), TITLE)).toContainText(PENDING_LINE)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-pending-${colorScheme}.png` })
    await page.clock.fastForward('03:00')
    await expect(card(lane(page, /^In progress/), TITLE)).toContainText(STALLED_LINE)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-try-again-${colorScheme}.png` })

    await page.goto(`${run.url}/projects/p-playground?task=t-onboarding`)
    await expect(page.getByRole('dialog', { name: TITLE }).getByRole('button', { name: 'Try again' })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-drawer-try-again-${colorScheme}.png` })

    await open(page, '/projects/p-acme')
    await page.evaluate(async () =>
      fetch('/api/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'task.create', payload: { title: 'Add a report', projectId: 'p-acme' } }) }),
    )
    await startButton(page, 'Add a report').click()
    await expect(card(lane(page, /^Pending/), 'Add a report')).toContainText("Couldn't start:")
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({ path: `test-results/shots/T07.04-card-error-${colorScheme}.png` })
  })
}
