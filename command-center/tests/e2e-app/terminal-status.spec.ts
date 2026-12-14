import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { connectTerminal } from '../../src/data/terminal.ts'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { hooksDir } from '../../server/claude/hooks/install.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { hasPrompt } from './prompt.ts'

// T17.03: Claude's hook events move the card of a task whose session runs in the terminal, the stub `claude` in a real
// pseudo-terminal. Events are posted to the helper as the hook script does (the token in a header, no Origin). The
// transcript the stub writes holds the final message `Stop` reads. "Fix login copy" is a fixture task with no session.
const TASK = 't-login-copy'
const TOKEN_HEADER = 'x-cc-hook-token'

const call = (app: App, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${app.helperPort}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${app.helperPort}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })

async function until(read: () => boolean | Promise<boolean>, what: string, ms = 20_000) {
  const deadline = Date.now() + ms
  while (!(await read())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

const store = async (app: App) => ((await (await call(app, '/api/state')).json()) as { store: Store }).store
const taskOf = async (app: App, id = TASK): Promise<Task> => (await store(app)).tasks.find((t) => t.id === id)!

/** Waits for the helper's first-run hook install and returns the secret the script is given. */
async function hookToken(app: App): Promise<string> {
  const file = path.join(hooksDir(app.dataDir), 'config.json')
  await until(() => existsSync(file), 'the hooks config')
  return (JSON.parse(readFileSync(file, 'utf8')) as { token: string }).token
}

const post = (app: App, token: string, body: object) =>
  fetch(`http://127.0.0.1:${app.helperPort}/api/hooks`, { method: 'POST', headers: { 'content-type': 'application/json', [TOKEN_HEADER]: token }, body: JSON.stringify(body) })

/** A terminal session of the task, open in the stub; resolves with what the test needs to drive it. */
async function openTerminal(app: App, taskId = TASK) {
  const created = await call(app, '/api/sessions', { method: 'POST', body: { owner: { kind: 'task', taskId }, view: 'terminal', permissionMode: 'acceptEdits' } })
  expect(created.status).toBe(201)
  const { sessionId, session } = (await created.json()) as { sessionId: string; session: ClaudeSession }
  const terminal = connectTerminal(sessionId, { baseUrl: `ws://127.0.0.1:${app.helperPort}`, token: app.helperToken })
  const state = { text: '' }
  terminal.onData((data) => (state.text += data))
  terminal.open(100, 30)
  await until(() => hasPrompt(state.text), 'the prompt')
  return { terminal, state, sessionId, claudeSessionId: session.claudeSessionId }
}

test('T17.03 posting hook events for the session moves the card (AC 1, 2, 3, 5)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const token = await hookToken(app)
    const { terminal, state, claudeSessionId } = await openTerminal(app)
    expect((await taskOf(app)).status).toBe('pending')

    await post(app, token, { hook_event_name: 'UserPromptSubmit', session_id: 'fx-other' })
    await post(app, token, { hook_event_name: 'Stop', session_id: 'fx-other' })
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect((await taskOf(app)).status, 'a hook for another session changes nothing').toBe('pending')

    await post(app, token, { hook_event_name: 'UserPromptSubmit', session_id: claudeSessionId })
    await until(async () => (await taskOf(app)).status === 'progress', 'In progress')

    await post(app, token, { hook_event_name: 'Notification', session_id: claudeSessionId, notification_type: 'permission_prompt', tool: 'WebFetch' })
    await until(async () => (await taskOf(app)).status === 'waiting', 'Waiting for you')
    expect((await taskOf(app)).session?.question).toBe('Use WebFetch?')

    terminal.send('all done\r')
    await until(() => state.text.includes('echo: all done'), 'the echo')
    await post(app, token, { hook_event_name: 'Stop', session_id: claudeSessionId })
    await until(async () => (await taskOf(app)).status === 'review', 'In review')
    expect((await taskOf(app)).session?.finalText).toBe('echo: all done')
    terminal.close()
  } finally {
    await app.stop()
  }
})

test('T17.03 without hooks the transcript poll moves the card within 5 s of the final message (AC 6)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    await hookToken(app)
    await until(async () => (await store(app)).meta.hooks?.state === 'installed', 'hooks installed')
    expect((await call(app, '/api/hooks/remove', { method: 'POST' })).status).toBe(200)
    await until(async () => (await store(app)).meta.hooks?.state !== 'installed', 'hooks removed')
    const { terminal, state } = await openTerminal(app)
    terminal.send('no hooks here\r')
    await until(() => state.text.includes('echo: no hooks here'), 'the echo')
    const written = Date.now()
    await until(async () => (await taskOf(app)).status === 'review', 'In review', 5000)
    expect(Date.now() - written).toBeLessThan(5000)
    expect((await taskOf(app)).session?.finalText).toBe('echo: no hooks here')
    terminal.close()
  } finally {
    await app.stop()
  }
})

test('T17.03 the terminal ending marks the session stopped and the card stays (AC 7)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const token = await hookToken(app)
    const { terminal, state, sessionId, claudeSessionId } = await openTerminal(app)
    await post(app, token, { hook_event_name: 'UserPromptSubmit', session_id: claudeSessionId })
    await until(async () => (await taskOf(app)).status === 'progress', 'In progress')
    terminal.send('/exit\r')
    await until(async () => (await store(app)).sessions.find((s) => s.id === sessionId)?.state === 'stopped', 'the session stopped')
    expect((await taskOf(app)).status).toBe('progress')
    expect(hasPrompt(state.text)).toBe(true)
  } finally {
    await app.stop()
  }
})

test('T21.04 a terminal session on a second account goes Waiting and back through the hooks, and a transcript under another home is logged (AC 1, 2, 3)', async () => {
  const app = await launchApp({ store: 'accounts' })
  try {
    const token = await hookToken(app)
    // The sign-in (T21.05) makes the account homes; here the test does, then installs in every home as Settings does.
    for (const id of ['acc-work0001', 'acc-old00001']) mkdirSync(path.join(app.dataDir, 'claude-accounts', id, 'home'), { recursive: true })
    const installed = await call(app, '/api/hooks/install', { method: 'POST' })
    expect(((await installed.json()) as { record: { state: string } }).record.state).toBe('installed')
    const homes = ((await (await call(app, '/api/hooks')).json()) as { homes: { accountId: string; state: string }[] }).homes
    expect(homes.map((h) => [h.accountId, h.state])).toEqual([['system', 'installed'], ['acc-work0001', 'installed'], ['acc-old00001', 'installed']])

    const taskId = randomUUID()
    const made = await call(app, '/api/commands', { method: 'POST', body: { type: 'task.create', payload: { id: taskId, title: 'Work task', projectId: 'p-work' } } })
    expect(made.status).toBe(200)
    const { terminal, state, sessionId, claudeSessionId } = await openTerminal(app, taskId)
    expect((await store(app)).sessions.find((s) => s.id === sessionId)?.accountId).toBe('acc-work0001')

    await post(app, token, { hook_event_name: 'UserPromptSubmit', session_id: claudeSessionId, cc_app_session: sessionId })
    await until(async () => (await taskOf(app, taskId)).status === 'progress', 'In progress')
    await post(app, token, { hook_event_name: 'Notification', session_id: claudeSessionId, cc_app_session: sessionId, notification_type: 'permission_prompt', tool: 'Bash' })
    await until(async () => (await taskOf(app, taskId)).status === 'waiting', 'Waiting for you')
    expect((await taskOf(app, taskId)).session?.question).toBe('Use Bash?')

    // The event names a transcript under System default's home: the status still follows the record, and one line is logged.
    const elsewhere = path.join(app.env.CC_CLAUDE_HOME!, 'projects', 'C--p', `${claudeSessionId}.jsonl`)
    await post(app, token, { hook_event_name: 'UserPromptSubmit', session_id: claudeSessionId, cc_app_session: sessionId, transcript_path: elsewhere })
    await until(async () => (await taskOf(app, taskId)).status === 'progress', 'back to In progress')
    terminal.send('all done\r')
    await until(() => state.text.includes('echo: all done'), 'the echo')
    await post(app, token, { hook_event_name: 'Stop', session_id: claudeSessionId, cc_app_session: sessionId, transcript_path: elsewhere })
    await until(async () => (await taskOf(app, taskId)).status === 'review', 'In review')
    expect((await taskOf(app, taskId)).session?.finalText).toBe('echo: all done')

    const log = readFileSync(path.join(app.dataDir, 'logs', 'server.log'), 'utf8')
    expect(log.split('\n').filter((line) => line.includes('[hooks] account-mismatch'))).toHaveLength(1)
    terminal.close()
  } finally {
    await app.stop()
  }
})
