import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ClaudeSession, Store } from '../../shared/model.ts'
import { tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { consoleHostsBelow } from './launchEnv.ts'

// T17.04: switching one session between the chat (the fake SDK) and the terminal (the stub `claude` in a real pseudo-terminal) in the
// app window. Both write their turns under the same fixture Claude home, so the history shows what was typed in either view.
test.setTimeout(120_000)

const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

const MOD = 'Control'
const frame = (app: App) => app.page.getByRole('region', { name: 'Claude terminal' })
const textarea = (app: App) => frame(app).locator('.xterm-helper-textarea')
const box = (app: App) => app.page.getByRole('textbox', { name: 'Message to Claude' })
const radio = (app: App, name: 'Chat' | 'Terminal') => app.page.getByRole('radio', { name })
const log = (app: App) => app.page.getByRole('log', { name: 'Session messages' })

const call = (app: App, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${app.helperPort}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${app.helperPort}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })

const store = async (app: App) => ((await (await call(app, '/api/state')).json()) as { store: Store }).store
const sessionOf = async (app: App, id: string): Promise<ClaudeSession> => (await store(app)).sessions.find((s) => s.id === id)!

/** Makes a session through the API and opens its page. */
async function openSession(app: App, body: object) {
  await expect(app.page.getByRole('main')).toBeVisible()
  const created = await call(app, '/api/sessions', { method: 'POST', body })
  expect(created.status).toBe(201)
  const { sessionId } = (await created.json()) as { sessionId: string }
  await app.page.goto(`${new URL(app.page.url()).origin}/sessions/${sessionId}`)
  return sessionId
}

async function stopApp(app: App) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('the app did not stop within 30 s')), 30_000)))
  try {
    await Promise.race([app.stop(), hung])
  } finally {
    clearTimeout(timer)
  }
}

const PROJECT = { kind: 'project', projectId: 'p-playground' }

test('T17.04 chat → terminal → chat keeps one session id and shows terminal turns in history; a reload keeps the view (AC 1, 2, 7)', async () => {
  const folder = tempFolder('cc-switch-args-')
  const argsLog = path.join(folder, 'args.jsonl')
  const app = await launchApp({ store: 'default', env: { CC_CLAUDE_ARGS_LOG: argsLog } })
  try {
    const { page } = app
    const id = await openSession(app, { owner: PROJECT, title: 'Switch me', prompt: 'hi there #scenario:reply' })
    await expect(log(app).getByText('hi there')).toBeVisible()
    await expect.poll(async () => (await sessionOf(app, id)).state).toBe('idle')
    const claudeSessionId = (await sessionOf(app, id)).claudeSessionId
    const sessionsBefore = (await store(app)).sessions.length

    // Idle: no confirm, the terminal opens on the same conversation.
    await radio(app, 'Terminal').click()
    await expect(frame(app)).toBeVisible()
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await expect(textarea(app)).toBeFocused()
    expect(await sessionOf(app, id)).toMatchObject({ view: 'terminal', claudeSessionId })
    const calls = readFileSync(argsLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { args: string[] })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.args.slice(0, 2)).toEqual(['--resume', claudeSessionId])

    // A reload opens the saved view.
    await page.reload()
    await expect(frame(app)).toBeVisible()
    await expect(radio(app, 'Terminal')).toBeChecked()

    // A turn typed in the terminal shows in the chat history, after the divider.
    await textarea(app).focus()
    await page.keyboard.type('from the terminal')
    await page.keyboard.press('Enter')
    await expect.poll(() => app.ptyLog()).toContain('echo: from the terminal')
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()
    await expect(page.getByText('Earlier in this conversation')).toBeVisible()
    await expect(log(app).getByText('from the terminal', { exact: true })).toBeVisible()
    await expect(log(app).getByText('hi there')).toBeVisible()

    // The next message continues the same session id; there is still one session record.
    await box(app).fill('and back #scenario:reply')
    await box(app).press('Enter')
    await expect(log(app).getByText('and back')).toBeVisible()
    await expect.poll(async () => (await sessionOf(app, id)).state).toBe('idle')
    expect(await sessionOf(app, id)).toMatchObject({ view: 'chat', claudeSessionId })
    expect((await store(app)).sessions).toHaveLength(sessionsBefore)
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T21.03 switch keeps the account home: chat, terminal and chat again all launch on the project account (AC 1, 2, 6)', async () => {
  const folder = tempFolder('cc-switch-account-')
  const argsLog = path.join(folder, 'args.jsonl')
  const envLog = path.join(folder, 'chat-env.jsonl')
  const app = await launchApp({ store: 'accounts', env: { CC_CLAUDE_ARGS_LOG: argsLog, CC_FAKE_SDK_ENV_LOG: envLog } })
  try {
    const home = path.join(app.dataDir, 'claude-accounts', 'acc-work0001', 'home')
    // The sign-in (T21.05) makes this folder; here the fixture does.
    mkdirSync(home, { recursive: true })
    const id = await openSession(app, { owner: { kind: 'project', projectId: 'p-work' }, title: 'On the work account', prompt: 'hi there #scenario:reply' })
    await expect.poll(async () => (await sessionOf(app, id)).state).toBe('idle')
    expect(await sessionOf(app, id)).toMatchObject({ accountId: 'acc-work0001' })

    await radio(app, 'Terminal').click()
    await expect(frame(app)).toBeVisible()
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()
    await expect.poll(async () => (await sessionOf(app, id)).view).toBe('chat')

    const chat = readFileSync(envLog, 'utf8').trim().split('\n').map((line) => (JSON.parse(line) as { configDir: string | null }).configDir)
    // The agenda's own calendar call logs here too (it runs on the global default, System default here); only the terminal's start resumes.
    const terminal = readFileSync(argsLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { args: string[]; configDir?: string }).filter((call) => call.args[0] === '--resume')
    expect(chat).toEqual([home, home])
    expect(terminal.map((call) => call.configDir)).toEqual([home])
    expect(await sessionOf(app, id)).toMatchObject({ accountId: 'acc-work0001' })
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T17.04 confirm while working; Cancel keeps the turn; Stop and switch leaves the task In progress (AC 3, 4, 13, 14)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    const id = await openSession(app, { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await box(app).fill('queued for later')
    await box(app).press('Enter')
    await expect(page.getByText('queued for later')).toBeVisible()

    await radio(app, 'Terminal').click()
    const dialog = page.getByRole('alertdialog', { name: 'Stop Claude and switch to the terminal?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await expect(dialog).toContainText('Your queued message will be paused; it waits for you in the chat.')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(radio(app, 'Terminal')).toBeFocused()
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    expect((await sessionOf(app, id)).view).toBe('chat')

    await radio(app, 'Terminal').click()
    await dialog.getByRole('button', { name: 'Stop and switch' }).click()
    await expect(frame(app)).toBeVisible()
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    const record = await sessionOf(app, id)
    expect(record).toMatchObject({ view: 'terminal' })
    expect(record).not.toHaveProperty('stopped')
    const task = (await store(app)).tasks.find((t) => t.id === 't-overdue')!
    expect(task.status).toBe('progress')
    expect(task.session).not.toHaveProperty('stopped')

    // Back in the chat the message waits, paused, and nothing was delivered; the stopped step is not "Stopped by you" (T17.07, CR17.04-01).
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()
    await expect(log(app).getByText('Start')).toBeVisible()
    await expect(page.getByText('Stopped by you')).toHaveCount(0)
    const live = (await (await call(app, `/api/sessions/${id}/live`)).json()) as { live: { state: string }; items: { text: string; paused?: true }[] }
    expect(live.live.state).toBe('none')
    expect(live.items).toEqual([expect.objectContaining({ text: 'queued for later', paused: true })])
  } finally {
    await stopApp(app)
  }
})

test('T17.04 keyboard only: Ctrl+[ from the terminal, switch to Chat, focus in the composer, and back (AC 11)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openSession(app, { owner: PROJECT, title: 'Keys', view: 'terminal' })
    await expect(frame(app)).toBeVisible()
    await textarea(app).focus()
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')

    await page.keyboard.press(`${MOD}+BracketLeft`)
    await expect(radio(app, 'Terminal')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(box(app)).toBeFocused()
    await expect(radio(app, 'Chat')).toBeChecked()

    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(radio(app, 'Chat')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(textarea(app)).toBeFocused()
    await expect(radio(app, 'Terminal')).toBeChecked()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(radio(app, 'Terminal')).toBeFocused()
  } finally {
    await stopApp(app)
  }
})

test('T17.04 the area list follows the view after a switch, and the keys are inert under the confirm (AC 12)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openSession(app, { owner: PROJECT, title: 'Areas', prompt: 'work #scenario:slow' })
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await box(app).focus()

    // Chat: Header, Messages, Message box (no request waits, so no Requests).
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(radio(app, 'Chat')).toBeFocused()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(log(app)).toBeFocused()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(box(app)).toBeFocused()

    // The keys do nothing while the confirm is open.
    await radio(app, 'Terminal').click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Stop and switch' }).click()
    await expect(frame(app)).toBeVisible()

    // Terminal: the two areas only.
    await expect(textarea(app)).toBeFocused()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(radio(app, 'Terminal')).toBeFocused()
    await page.keyboard.press(`${MOD}+BracketRight`)
    await expect(textarea(app)).toBeFocused()
  } finally {
    await stopApp(app)
  }
})

test('T17.04 the switch confirm has no axe violations, light and dark (AC 10)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openSession(app, { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await radio(app, 'Terminal').click()
    const dialog = page.getByRole('alertdialog', { name: 'Stop Claude and switch to the terminal?' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAccessibleDescription(/in the middle of a step/)
    // Axe's own runner opens a second page, which the app's window cannot, so the library runs inside the page.
    await page.evaluate(AXE_SOURCE)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme)
      // The colours ease to the new theme, so axe is asked again until they have settled.
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const axe = (window as unknown as { axe: { run(options: object): Promise<{ violations: { id: string }[] }> } }).axe
              return (await axe.run({ rules: { 'target-size': { enabled: true } } })).violations.map((violation) => violation.id)
            }),
          { message: scheme },
        )
        .toEqual([])
    }
  } finally {
    await stopApp(app)
  }
})

const RECEIPT = /^Run `npm test`\? Cancelled when you switched to the terminal\. Claude asks again when it continues\.$/

async function axeViolations(app: App, scheme: 'light' | 'dark') {
  await app.page.emulateMedia({ colorScheme: scheme })
  await expect.poll(() => app.page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme)
  return app.page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run(options: object): Promise<{ violations: { id: string }[] }> } }).axe
    return (await axe.run({ rules: { 'target-size': { enabled: true } } })).violations.map((violation) => violation.id)
  })
}

test('T17.07 Stop and switch, back to Chat: no Stopped by you in the chat history, also after a reload (AC 1, 3, 10)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    const id = await openSession(app, { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await radio(app, 'Terminal').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop and switch' }).click()
    await expect(frame(app)).toBeVisible()
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()
    await expect(log(app).getByText('Start')).toBeVisible()
    await expect(page.getByText('Stopped by you')).toHaveCount(0)
    expect((await sessionOf(app, id)).switches).toHaveLength(1)

    await page.reload()
    await expect(log(app).getByText('Start')).toBeVisible()
    await expect(page.getByText('Stopped by you')).toHaveCount(0)
    expect((await sessionOf(app, id)).state).not.toBe('stopped')
    expect((await store(app)).tasks.find((t) => t.id === 't-overdue')!.status).toBe('progress')
  } finally {
    await stopApp(app)
  }
})

test('T17.07 permission card, Stop and switch, back to Chat: the C-PERM-14 receipt shows, after a reload too, axe clean light and dark (AC 2, 3, 11)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openSession(app, { owner: PROJECT, title: 'Ask me', prompt: 'Go #scenario:permission' })
    await expect(page.getByRole('button', { name: 'Allow once' })).toBeVisible()
    await radio(app, 'Terminal').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop and switch' }).click()
    await expect(frame(app)).toBeVisible()
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()

    await expect(page.getByRole('group', { name: RECEIPT })).toHaveCount(1)
    await expect(page.getByText('Stopped by you')).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('group', { name: RECEIPT })).toHaveCount(1)
    await expect(page.getByText('Stopped by you')).toHaveCount(0)

    await page.evaluate(AXE_SOURCE)
    for (const scheme of ['light', 'dark'] as const) await expect.poll(() => axeViolations(app, scheme), { message: scheme }).toEqual([])
  } finally {
    await stopApp(app)
  }
})

test('T17.07 Stop by Juan still shows Stopped by you, after a switch away and back and a reload (AC 5, 6)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    const id = await openSession(app, { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(log(app).getByText('Stopped by you')).toBeVisible()
    await expect.poll(async () => (await sessionOf(app, id)).state).not.toBe('working')

    // Idle now: the switch needs no confirm and records no mark.
    await radio(app, 'Terminal').click()
    await expect(frame(app)).toBeVisible()
    await radio(app, 'Chat').click()
    await expect(box(app)).toBeFocused()
    expect(await sessionOf(app, id)).not.toHaveProperty('switches')
    await expect(log(app).getByText('Stopped by you')).toBeVisible()
    await page.reload()
    await expect(log(app).getByText('Stopped by you')).toBeVisible()
  } finally {
    await stopApp(app)
  }
})

test('T17.08 no process is left after Terminal and back (AC 1)', async () => {
  test.skip(process.platform !== 'win32', 'ConPTY starts a conhost.exe per terminal; macOS and Linux have none')
  const app = await launchApp({ store: 'default' })
  try {
    const id = await openSession(app, { owner: PROJECT, title: 'Release me', prompt: 'hi there #scenario:reply' })
    await expect(log(app).getByText('hi there')).toBeVisible()
    await expect.poll(async () => (await sessionOf(app, id)).state).toBe('idle')
    for (let round = 0; round < 2; round++) {
      await radio(app, 'Terminal').click()
      await expect(frame(app)).toBeVisible()
      await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
      await radio(app, 'Chat').click()
      await expect(box(app)).toBeFocused()
    }
    await expect.poll(() => consoleHostsBelow(app.helperPid), { timeout: 10_000, intervals: [500] }).toEqual([])
  } finally {
    await stopApp(app)
  }
})

test('T17.09 force to terminal then straight back to chat, 20 times (AC 1, 6)', async () => {
  // Stopping the slow turn takes the switch about 5 s, so a round is about 7 s.
  test.setTimeout(240_000)
  const app = await launchApp({ store: 'default' })
  try {
    const id = await openSession(app, { owner: PROJECT, title: 'Round trips', prompt: 'Go #scenario:slow' })
    await expect.poll(async () => (await sessionOf(app, id)).state).toBe('working')
    for (let round = 0; round < 20; round++) {
      // Both posts leave together; the server must run them one after the other.
      const there = call(app, `/api/sessions/${id}/view`, { method: 'POST', body: { to: 'terminal', force: true } })
      const back = call(app, `/api/sessions/${id}/view`, { method: 'POST', body: { to: 'chat' } })
      const [first, second] = await Promise.all([there, back])
      const failure = [first, second].find((r) => r.status !== 200)
      expect([round, failure?.status, failure && (await failure.text())]).toEqual([round, undefined, undefined])
      expect([round, (await sessionOf(app, id)).view]).toEqual([round, 'chat'])
      // The next round has a turn to stop again.
      expect((await call(app, `/api/sessions/${id}/send`, { method: 'POST', body: { text: 'Again #scenario:slow' } })).status).toBe(200)
      await expect.poll(async () => (await sessionOf(app, id)).state).toBe('working')
    }
    expect(await (await call(app, `/api/sessions/${id}/history`)).text()).not.toContain('Stopped by you')
  } finally {
    await stopApp(app)
  }
})
