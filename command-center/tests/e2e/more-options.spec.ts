import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { tempFolder } from '../fixtures/sandbox.ts'

// More options and background runs (T07.05) on the `default` store, with the stub standing in for `claude` (ADR-011) and its
// argument log on. Every test starts its own server, because starting writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let argsLog = ''

const TITLE = 'Fix login copy'
const ID = 't-login-copy'
const ACCEPT_EDITS = 'Accept edits: Claude can edit files; anything else that needs approval is refused.'
const ALLOW_COMMANDS = 'Allow commands: Claude can run commands in this folder without asking.'

test.beforeEach(async () => {
  test.setTimeout(120_000)
  argsLog = path.join(tempFolder('cc-more-options-'), 'args.log')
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
const drawerOf = (page: Page) => page.getByRole('dialog', { name: TITLE, exact: true })
const dialogOf = (page: Page) => page.getByRole('dialog', { name: `Start “${TITLE}” in Claude` })
const taskOf = async (id = ID) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const calls = () =>
  readFileSync(argsLog, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { args: string[]; cwd: string })
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1]
/** The process the stub's slow run started as its tool, for a Stop that must end the tree (`CC_STUB_CHILD_PID_FILE`). */
const childPidFile = () => path.join(path.dirname(argsLog), 'child.pid')
const toolPid = async () => {
  // The tool exists only after the stub (a Node process) has started and started the tool in turn: two process start-ups, slow under load.
  await expect.poll(() => existsSync(childPidFile()) && readFileSync(childPidFile(), 'utf8') !== '', { timeout: 30_000 }).toBe(true)
  return Number(readFileSync(childPidFile(), 'utf8'))
}

async function post(route: string, body: unknown) {
  return fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

async function start(page: Page, env: Record<string, string> = {}, route = `/projects/p-playground?task=${ID}`) {
  run = await startFixtureServer('default', undefined, { CC_CLAUDE_ARGS_LOG: argsLog, ...env })
  await page.goto(`${run.url}${route}`)
  await expect(drawerOf(page)).toBeVisible()
}

/** Opens More options, optionally picks In the background and replaces the prompt, and presses Start. */
async function startFromDialog(page: Page, { background = true, prompt }: { background?: boolean; prompt?: string } = {}) {
  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  const dialog = dialogOf(page)
  await expect(dialog).toBeVisible()
  if (background) await dialog.getByRole('radio', { name: 'In the background' }).click()
  if (prompt !== undefined) await dialog.getByRole('textbox', { name: 'Prompt' }).fill(prompt)
  await dialog.getByRole('button', { name: 'Start in Claude' }).click()
}

const settled = (where: Locator) => expect(where).toBeVisible()

test('T07.05 More options prefills the prompt, offers no picker or Git, and Escape returns focus to it (AC 1)', async ({ page }) => {
  await start(page)
  const details = 'The button says Sign on, and the error says Log in.'
  const saved = await post('/api/commands', { type: 'task.patch', payload: { id: ID, set: { details } }, expect: { details: (await taskOf()).details } })
  expect(saved.status).toBe(200)
  await expect(drawerOf(page).getByRole('textbox', { name: 'Details' })).toHaveValue(details)
  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  const dialog = dialogOf(page)
  await settled(dialog)
  const prompt = dialog.getByRole('textbox', { name: 'Prompt' })
  await expect(prompt).toBeFocused()
  await expect(prompt).toHaveValue(`${TITLE}\n\n${details.trim()}`)
  await expect(dialog.getByRole('radiogroup', { name: 'Runs in' })).toBeVisible()
  await expect(dialog.getByRole('radio', { name: 'Claude desktop app' })).toBeChecked()
  await expect(dialog.getByText(/branch|worktree|pull request/i)).toHaveCount(0)
  await expect(dialog.getByRole('combobox')).toHaveCount(0)
  await expect(dialog.getByRole('listbox')).toHaveCount(0)
  await expect(dialog).toContainText('Fixture Playground Project')

  // Tab stays in the Dialog, not the drawer behind it, in both directions.
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(drawerOf(page)).toBeVisible()
  await expect(drawerOf(page).getByRole('button', { name: 'More options' })).toBeFocused()
})

test('T07.05 In the background starts claude with acceptEdits and the task links to the session at once (AC 2)', async ({ page }) => {
  await start(page)
  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  await dialogOf(page).getByRole('radio', { name: 'In the background' }).click()
  await expect(dialogOf(page).getByText(ACCEPT_EDITS)).toBeVisible()
  await dialogOf(page).getByRole('textbox', { name: 'Prompt' }).fill(`${TITLE} #scenario:needs-input`)
  await dialogOf(page).getByRole('button', { name: 'Start in Claude' }).click()
  await expect(dialogOf(page)).toHaveCount(0)

  const { session } = await taskOf()
  expect(session).toMatchObject({ kind: 'background', permissionMode: 'acceptEdits', cliSessionId: expect.stringMatching(/^[0-9a-f-]{36}$/) })
  await expect.poll(() => calls().length).toBe(1)
  const [call] = calls()
  expect(call!.args.slice(0, 3)).toEqual(['-p', '--output-format', 'json'])
  expect(flag(call!.args, '--permission-mode')).toBe('acceptEdits')
  expect(flag(call!.args, '--session-id')).toBe(session!.cliSessionId)
  expect(call!.args).toContain('--append-system-prompt')
  expect(call!.cwd).toBe((await taskOf()).session!.folder)

  // The stub ends its turn asking, so the follower moves the task to Waiting for you.
  await expect.poll(async () => (await taskOf()).status, { timeout: 20_000 }).toBe('waiting')
  expect((await taskOf()).session!.question).toBeTruthy()
})

test('T07.05 a project that allows commands runs with auto, and the dialog says so (AC 3)', async ({ page }) => {
  await start(page)
  const playground = (await run.state()).projects.find((p) => p.id === 'p-playground')!
  const patched = await post('/api/commands', { type: 'project.patch', payload: { id: playground.id, set: { allowCommands: true } }, expect: { allowCommands: false } })
  expect(patched.status).toBe(200)

  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  await dialogOf(page).getByRole('radio', { name: 'In the background' }).click()
  await expect(dialogOf(page).getByText(ALLOW_COMMANDS)).toBeVisible()
  await expect(dialogOf(page).getByText(ACCEPT_EDITS)).toHaveCount(0)
  await dialogOf(page).getByRole('textbox', { name: 'Prompt' }).fill(`${TITLE} #scenario:needs-input`)
  await dialogOf(page).getByRole('button', { name: 'Start in Claude' }).click()
  await expect.poll(() => calls().length).toBe(1)
  expect(flag(calls()[0]!.args, '--permission-mode')).toBe('auto')
  expect((await taskOf()).session!.permissionMode).toBe('auto')
})

test('T07.05 Stop on a slow run ends the process and leaves the task Waiting with "Stopped by you" (AC 4)', async ({ page }) => {
  await start(page, { CC_STUB_CHILD_PID_FILE: childPidFile() })
  await startFromDialog(page, { prompt: `${TITLE} #scenario:slow` })
  await expect(dialogOf(page)).toHaveCount(0)
  // Focus goes to the strip that replaced the dashed card, not to the page.
  await expect(drawerOf(page).getByRole('region', { name: 'Background run' })).toBeFocused()
  const { pid } = (await taskOf()).session!
  expect(pid).toBeGreaterThan(0)
  expect(alive(pid!)).toBe(true)
  const tool = await toolPid()
  expect(alive(tool)).toBe(true)

  await drawerOf(page).getByRole('button', { name: 'Stop' }).click()
  // Stop ends the whole tree with taskkill and waits for the exit, then the change reaches the page: slow under load.
  await expect(drawerOf(page).getByText('Stopped by you', { exact: false }).first()).toBeVisible({ timeout: 30_000 })
  await expect(drawerOf(page).getByRole('button', { name: 'Stop' })).toHaveCount(0)
  await expect.poll(() => alive(pid!), { timeout: 30_000 }).toBe(false)
  await expect.poll(() => alive(tool), { timeout: 30_000 }).toBe(false)
  const stopped = await taskOf()
  expect(stopped.status).toBe('waiting')
  expect(stopped.session).toMatchObject({ stopped: { by: 'you' }, cliSessionId: expect.any(String) })
  expect(stopped.session!.pid).toBeUndefined()
  expect(stopped.history.at(-1)).toMatchObject({ status: 'waiting', text: 'Stopped by you' })
  await expect(drawerOf(page).getByText('Stopped by you', { exact: true })).toBeVisible()
})

test('T07.05 with no Claude CLI the error names Settings → Machine and nothing starts (AC 6)', async ({ page }) => {
  await start(page, { CC_FIXTURE_CLAUDE_BIN: path.join(path.dirname(argsLog), 'nowhere', 'claude') })
  await startFromDialog(page, { prompt: `${TITLE} #scenario:slow` })
  const dialog = dialogOf(page)
  await expect(dialog.getByRole('alert')).toContainText("Couldn't start Claude: the Claude CLI wasn't found. See Settings → Machine.")
  await expect(dialog.getByRole('textbox', { name: 'Prompt' })).toHaveValue(`${TITLE} #scenario:slow`)
  expect(calls()).toEqual([])
  const task = await taskOf()
  expect(task.status).toBe('pending')
  expect(task.session).toBeUndefined()
})

test('T07.05 archiving or deleting the project ends its background run (AC 8)', async ({ page }) => {
  await start(page, { CC_STUB_CHILD_PID_FILE: childPidFile() })
  await startFromDialog(page, { prompt: `${TITLE} #scenario:slow` })
  await expect(dialogOf(page)).toHaveCount(0)
  const first = (await taskOf()).session!.pid!
  expect(alive(first)).toBe(true)
  const tool = await toolPid()
  const project = (await run.state()).projects.find((p) => p.id === 'p-playground')!
  expect((await post('/api/commands', { type: 'project.archive', payload: { id: project.id }, expect: { rev: project.rev } })).status).toBe(200)
  await expect.poll(() => alive(first)).toBe(false)
  await expect.poll(() => alive(tool)).toBe(false)
  expect((await taskOf()).session).toMatchObject({ stopped: { by: 'archive' } })

  // Unarchived and started again on another task, the delete does the same.
  const archived = (await run.state()).projects.find((p) => p.id === 'p-playground')!
  expect((await post('/api/commands', { type: 'project.unarchive', payload: { id: project.id }, expect: { rev: archived.rev } })).status).toBe(200)
  const other = 't-onboarding'
  rmSync(childPidFile(), { force: true })
  expect((await post('/api/claude/start', { taskId: other, mode: 'background', prompt: 'Go #scenario:slow' })).status).toBe(200)
  const second = (await taskOf(other)).session!.pid!
  expect(alive(second)).toBe(true)
  const secondTool = await toolPid()
  const unarchived = (await run.state()).projects.find((p) => p.id === 'p-playground')!
  expect((await post('/api/commands', { type: 'project.delete', payload: { id: project.id }, expect: { rev: unarchived.rev } })).status).toBe(200)
  await expect.poll(() => alive(second)).toBe(false)
  await expect.poll(() => alive(secondTool)).toBe(false)
})

const focused = (page: Page) => page.evaluate(() => ({ tag: document.activeElement?.tagName, inDrawer: !!document.activeElement?.closest('[role="dialog"]') }))

test('T07.05 focus stays in the drawer after Stop, with the keyboard (QA07.05-01)', async ({ page }) => {
  await start(page)
  const drawer = drawerOf(page)
  await drawer.getByRole('button', { name: 'More options' }).click()
  await dialogOf(page).getByRole('radio', { name: 'In the background' }).click()
  await dialogOf(page).getByRole('textbox', { name: 'Prompt' }).fill(`${TITLE} #scenario:slow`)
  await dialogOf(page).getByRole('button', { name: 'Start in Claude' }).focus()
  await page.keyboard.press('Enter')
  const strip = drawer.getByRole('region', { name: 'Background run' })
  await expect(strip).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(strip.getByRole('button', { name: 'Open a copy in Claude' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(strip.getByRole('button', { name: 'Stop' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(strip).toHaveCount(0)
  await expect(drawer.getByRole('heading', { name: TITLE })).toBeFocused()
  expect(await focused(page)).toEqual({ tag: 'H2', inDrawer: true })
})

test('T07.05 focus stays in the drawer when the run ends while the strip has it (QA07.05-02)', async ({ page }) => {
  await start(page)
  await drawerOf(page).getByRole('button', { name: 'More options' }).click()
  await dialogOf(page).getByRole('radio', { name: 'In the background' }).click()
  await dialogOf(page).getByRole('button', { name: 'Start in Claude' }).focus()
  await page.keyboard.press('Enter')
  // The stub's default run finishes at once: the strip may take focus and lose it again.
  await expect.poll(async () => (await taskOf()).session?.pid, { timeout: 20_000 }).toBeUndefined()
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(drawerOf(page).getByRole('region', { name: 'Background run' })).toHaveCount(0)
  await expect.poll(() => focused(page)).toEqual({ tag: 'H2', inDrawer: true })
})
