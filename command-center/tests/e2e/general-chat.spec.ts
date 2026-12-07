import { appendFileSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ClaudeSession, Task } from '../../shared/model.ts'
import { projectDirName, transcriptWriter } from '../fixtures/claude-lines.mjs'
import { startFixtureServer } from '../fixture-server.ts'

// T18.02: a general task's conversation is its chat session (read-only tools, the conversations folder) on the `default` store and the fake SDK
// (`#scenario:<name>` ends a message). Kevin has no conversation; Steven has a saved v1 one (`fx-chat`) whose transcript the store does not ship, so
// the tests that need it write it into the server's Claude home first. Every test starts its own server, because sending writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

const KEVIN = 'Give Kevin feedback about undocumented Jira tickets'
const STEVEN = 'Help Steven understand the Agent SDK'
const ASKED = 'What is the quickest way to explain the Agent SDK to someone new?'
const ANSWERED = 'Start with the loop: it sends a prompt, the model asks for tools, the SDK runs them and feeds results back until the model answers.'
const HELLO = 'Hello. This is the fake Claude: nothing here costs tokens.'

test.beforeEach(() => test.setTimeout(120_000))
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

async function start(page: Page, route: string) {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}${route}`)
}

const drawer = (page: Page, name: string) => page.getByRole('dialog', { name })
const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const log = (page: Page) => page.getByRole('log', { name: 'Session messages' })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const sessionsOf = async (taskId: string) => (await run.state()).sessions.filter((s: ClaudeSession) => s.owner.kind === 'task' && s.owner.taskId === taskId)

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

/** Claude's transcript of Steven's conversation, where the session will look for it: under the conversations folder's project directory. */
function writeTranscript() {
  const cwd = path.join(realpathSync.native(run.dataDir()), 'conversations')
  const dir = path.join(run.claudeHome(), 'projects', projectDirName(cwd))
  mkdirSync(dir, { recursive: true })
  const w = transcriptWriter({ sessionId: 'fx-chat', cwd })
  appendFileSync(path.join(dir, 'fx-chat.jsonl'), [w.user(ASKED), w.text(ANSWERED)].map((l) => JSON.stringify(l) + '\n').join(''))
  return path.join(dir, 'fx-chat.jsonl')
}

test('T18.02 t-steven history then continue: the drawer opens his conversation as one session, the earlier messages show and a new one continues the same Claude session', async ({ page }) => {
  run = await startFixtureServer('default')
  const transcript = writeTranscript()
  await page.goto(`${run.url}/general?task=t-steven`)
  const d = drawer(page, STEVEN)
  const row = d.getByRole('link', { name: /Help Steven understand the Agent SDK/ })
  await expect(row).toHaveAttribute('href', /^\/sessions\//)
  await expect(row).toContainText("Claude can read files and search the web. It can't change anything.")
  // One row and no composer in the drawer.
  await expect(d.getByRole('textbox', { name: /Message/ })).toHaveCount(0)
  await expect(d.getByRole('link', { name: /Help Steven/ })).toHaveCount(1)
  await expect.poll(async () => (await sessionsOf('t-steven')).length).toBe(1)
  const made = (await sessionsOf('t-steven'))[0]!
  expect(made).toMatchObject({ claudeSessionId: 'fx-chat', readOnly: true, owner: { kind: 'task', taskId: 't-steven' } })

  await row.click()
  await expect(page).toHaveURL(new RegExp(`/sessions/${made.id}$`))
  await expect(log(page).getByText(ASKED)).toBeVisible()
  await expect(log(page).getByText(ANSWERED)).toBeVisible()
  await expect(page.getByText('Read-only')).toBeVisible()
  await expect(page.getByRole('link', { name: 'General tasks', exact: true })).toHaveAttribute('href', '/general')

  await say(page, 'and hooks? #scenario:reply')
  await expect(log(page).getByText(HELLO).first()).toBeVisible()
  const after = await sessionsOf('t-steven')
  expect(after.map((s) => s.claudeSessionId)).toEqual(['fx-chat'])
  expect(readFileSync(transcript, 'utf8')).toContain('and hooks?')
  // Same transcript file, no second one.
  expect(readdirSync(path.dirname(transcript))).toEqual(['fx-chat.jsonl'])
})

test('T18.02 no transcript fallback: the old messages show read-only with the note, and a new message starts a fresh session', async ({ page }) => {
  await start(page, '/general?task=t-steven')
  const d = drawer(page, STEVEN)
  await expect(d.getByText("Can't continue this conversation: its transcript is gone.")).toBeVisible()
  await expect(d.getByText(ASKED)).toBeVisible()
  await expect(d.getByText(ANSWERED)).toBeVisible()
  await expect(d.getByRole('textbox', { name: /Message/ })).toHaveCount(0)
  expect(await sessionsOf('t-steven')).toEqual([])

  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await expect(page).toHaveURL(/\/sessions\/new\?for=t-steven$/)
  await say(page, 'Let us start again #scenario:reply')
  await expect(log(page).getByText(HELLO).first()).toBeVisible()
  const [fresh] = await sessionsOf('t-steven')
  expect(fresh!.claudeSessionId).not.toBe('fx-chat')
  expect((await taskOf('t-steven')).chat?.sessionId).toBe('fx-chat')
})

test('T18.02 drawer shows one session row; Talk to Claude prefills title and details, sends nothing, and keeps the task where it was', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByLabel('Details').fill('Three tickets have no steps to reproduce.')
  await d.getByLabel('Details').blur()
  await expect.poll(async () => (await taskOf('t-kevin')).details).toBe('Three tickets have no steps to reproduce.')
  const before = await taskOf('t-kevin')
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await expect(page).toHaveURL(/\/sessions\/new\?for=t-kevin$/)
  await expect(box(page)).toHaveValue(`${KEVIN}\n\nThree tickets have no steps to reproduce.`)
  await expect(box(page)).toBeFocused()
  await expect(page.getByText('Read-only')).toBeVisible()
  expect(await sessionsOf('t-kevin')).toEqual([])

  await box(page).press('End')
  await page.keyboard.type(' #scenario:tools')
  await box(page).press('Enter')
  // Claude has only the reading and web tools, and the Edit call is not made (R-CL-41).
  await expect(log(page).getByText(/Read, Glob, Grep, WebSearch, WebFetch/)).toBeVisible()
  await expect(log(page).getByText(/Editing /)).toHaveCount(0)
  await expect.poll(async () => (await sessionsOf('t-kevin')).length).toBe(1)
  const [session] = await sessionsOf('t-kevin')
  expect(session).toMatchObject({ readOnly: true, title: KEVIN })

  // Back in the drawer: one row, no composer; the task's status and card did not change by the conversation (Q-022).
  await page.getByRole('link', { name: KEVIN }).click()
  await expect(page).toHaveURL(/\/general\?task=t-kevin$/)
  await expect(d.getByRole('link', { name: new RegExp(KEVIN) })).toHaveCount(1)
  await expect(d.getByRole('textbox', { name: /Message/ })).toHaveCount(0)
  const after = await taskOf('t-kevin')
  expect(after.status).toBe(before.status)
  expect(after.session).toBeUndefined()
})

test('T18.02 the conversation does not change the status of the task (AC 7)', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const before = (await taskOf('t-kevin')).status
  await page.goto(`${run.url}/sessions/new?for=t-kevin`)
  await say(page, `${KEVIN} #scenario:reply`)
  await expect(log(page).getByText(HELLO).first()).toBeVisible()
  await expect.poll(async () => (await sessionsOf('t-kevin'))[0]?.state).toBe('idle')
  expect((await taskOf('t-kevin')).status).toBe(before)
  await say(page, 'One more #scenario:reply')
  await expect.poll(async () => (await sessionsOf('t-kevin'))[0]?.lastActivityAt).toBeGreaterThan(0)
  expect((await taskOf('t-kevin')).status).toBe(before)
})

test('T18.02 moved into a project: the conversation keeps working, the card keeps its tag, and the task cannot be started a second time', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  await page.goto(`${run.url}/sessions/new?for=t-kevin`)
  await say(page, `${KEVIN} #scenario:reply`)
  await expect(log(page).getByText(HELLO).first()).toBeVisible()
  const [session] = await sessionsOf('t-kevin')

  await page.goto(`${run.url}/general?task=t-kevin`)
  const d = drawer(page, KEVIN)
  await d.getByLabel('Project', { exact: true }).selectOption({ label: 'Playground' })
  await expect.poll(async () => (await taskOf('t-kevin')).projectId).toBe('p-playground')
  // The drawer still shows the conversation, and does not offer to start Claude on the task.
  await expect(d.getByRole('link', { name: new RegExp(KEVIN) })).toHaveCount(1)
  await expect(d.getByRole('button', { name: /Start in Claude/ })).toHaveCount(0)

  await d.getByRole('link', { name: new RegExp(KEVIN) }).click()
  await expect(page).toHaveURL(new RegExp(`/sessions/${session!.id}$`))
  await expect(page.getByRole('link', { name: 'Playground', exact: true })).toBeVisible()
  await say(page, 'And the second ticket? #scenario:reply')
  await expect(log(page).getByText('And the second ticket?')).toBeVisible()
  await expect(log(page).getByText(HELLO)).toHaveCount(2)
  expect((await sessionsOf('t-kevin')).map((s) => s.id)).toEqual([session!.id])

  const res = await page.request.post(`${run.url}/api/sessions`, { headers: { origin: run.url }, data: { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Start again' } })
  expect(res.status()).toBe(409)
})

test('T18.02 the old send route answers 404', async ({ page }) => {
  await start(page, '/general')
  const res = await page.request.post(`${run.url}/api/conversations/t-kevin/send`, { headers: { origin: run.url }, data: { text: 'hi' } })
  expect(res.status()).toBe(404)
})

test('T18.07 two tabs send at once: one conversation, the other tab keeps its words and offers Open conversation', async ({ page, context }) => {
  run = await startFixtureServer('default')
  const other = await context.newPage()
  await Promise.all([page.goto(`${run.url}/sessions/new?for=t-kevin`), other.goto(`${run.url}/sessions/new?for=t-kevin`)])
  await box(page).fill('First tab #scenario:reply')
  await box(other).fill('Second tab #scenario:reply')
  await Promise.all([box(page).press('Enter'), box(other).press('Enter')])

  await expect.poll(async () => (await sessionsOf('t-kevin')).length).toBe(1)
  const [session] = await sessionsOf('t-kevin')
  const pages = [page, other]
  await expect.poll(() => pages.filter((p) => p.url().endsWith(`/sessions/${session!.id}`)).length).toBe(1)
  const loser = pages.find((p) => p.url().includes('/sessions/new'))!
  const note = loser.getByRole('alert')
  await expect(note).toHaveText(/^Couldn't send: This task already has a Claude conversation\.(?!\.)/)
  await expect(loser.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  expect(await box(loser).inputValue()).toMatch(/ tab #scenario:reply$/)

  const link = loser.getByRole('link', { name: 'Open conversation' })
  await expect(link).toHaveAttribute('href', `/sessions/${session!.id}`)
  await link.click()
  await expect(loser).toHaveURL(new RegExp(`/sessions/${session!.id}$`))
  expect((await sessionsOf('t-kevin')).map((s) => s.id)).toEqual([session!.id])
})

test('T18.07 a stale Talk to Claude page goes to the conversation, and Back does not return to it', async ({ page }) => {
  run = await startFixtureServer('default')
  const made = await page.request.post(`${run.url}/api/sessions`, { headers: { origin: run.url }, data: { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Hello #scenario:reply' } })
  const { sessionId } = (await made.json()) as { sessionId: string }
  await page.goto(`${run.url}/general`)
  await page.goto(`${run.url}/sessions/new?for=t-kevin`)
  await expect(page).toHaveURL(new RegExp(`/sessions/${sessionId}$`))
  await expect(log(page).getByText(HELLO).first()).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/general$/)
})
