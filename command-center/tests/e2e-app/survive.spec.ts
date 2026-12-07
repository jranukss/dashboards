import { rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ChatItem } from '../../shared/chat.ts'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { askHello, askStop, controlPath } from '../../server/host/control.ts'
import { connectTerminal } from '../../src/data/terminal.ts'
import type { TerminalConnection } from '../../src/data/terminal.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import { switchToTerminal } from './view.ts'
import type { App } from './launch.ts'
import { hasPrompt } from './prompt.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.04: Claude keeps working while the app is closed (the helper outlives it, T20.01), and the app on the next start finds
// the sessions where they got to. The fake SDK also starts the stub `claude` (CC_FAKE_SDK_PROCESS), so a chat session has a
// real pid to compare before and after; `#long-ms:<n>` stretches the `long` scenario so a turn is still streaming on reopen.
test.setTimeout(150_000)

const pipeOf = (app: App) => controlPath(app.dataDir, app.env)
const call = (port: number, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${port}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })
const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!
const taskIn = (store: Store, id: string) => store.tasks.find((t: Task) => t.id === id)!

interface LiveAnswer {
  turn?: { items: ChatItem[] }
  prompts: { promptId: string }[]
}
const liveOf = async (port: number, sessionId: string) => (await (await call(port, `/api/sessions/${sessionId}/live`)).json()) as LiveAnswer
/** The text of the turn's `claude` item as the helper has it now. */
const streamed = async (port: number, sessionId: string) => {
  const item = (await liveOf(port, sessionId)).turn?.items.find((i) => i.kind === 'claude')
  return item && 'text' in item ? item.text : ''
}

async function start(port: number, taskId: string, prompt: string) {
  const created = await call(port, '/api/sessions', { method: 'POST', body: { owner: { kind: 'task', taskId }, prompt } })
  expect(created.status, await created.clone().text()).toBe(201)
  const { sessionId } = (await created.json()) as { sessionId: string }
  return sessionId
}

/** Waits for the session's state, and its pid when it has a process. */
const waitForState = (port: number, sessionId: string, state: ClaudeSession['state']) =>
  expect.poll(async () => {
    const session = sessionIn(await stateOf(port), sessionId)
    return session.state === state && session.pid !== undefined
  }).toBe(true)

const launchWithStub = (extra: { root?: string; pipe?: string; env?: Record<string, string> } = {}) => {
  const spare = tempFolder('cc-survive-')
  return launchApp({ store: 'default', root: extra.root, pipe: extra.pipe, env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_CHILD_PID_FILE: path.join(spare, 'child.pid'), ...extra.env } }).then((app) => ({ app, spare }))
}
type Launched = Awaited<ReturnType<typeof launchWithStub>>

/** Runs `body` on an app that is quit and launched again on the same data; stops whatever is left and removes the spare folders. */
async function acrossQuit(body: (first: App, reopen: () => Promise<App>) => Promise<void>, env?: Record<string, string>) {
  const first = await launchWithStub({ env })
  const later: Launched[] = []
  try {
    await body(first.app, async () => {
      await first.app.quit()
      const again = await launchWithStub({ root: first.app.root, pipe: first.app.pipe, env })
      later.push(again)
      return again.app
    })
  } finally {
    for (const { app, spare } of later.reverse()) {
      await app.stop()
      rmSync(spare, { recursive: true, force: true })
    }
    await first.app.stop()
    rmSync(first.spare, { recursive: true, force: true })
  }
}

const openSession = async (app: App, sessionId: string) => {
  await app.page.goto(`${new URL(app.page.url()).origin}/sessions/${sessionId}`)
  return app.page.getByRole('log', { name: 'Session messages' })
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('T20.04 chat keeps streaming across quit and reopen; same pid (AC 1)', async () => {
  await acrossQuit(async (first, reopen) => {
    const sessionId = await start(first.helperPort, 't-login-copy', 'Fix the copy #long-ms:60000 #scenario:long')
    await waitForState(first.helperPort, sessionId, 'working')
    const pid = sessionIn(await stateOf(first.helperPort), sessionId).pid!
    await expect.poll(() => streamed(first.helperPort, sessionId)).toContain('word5 ')
    const before = (await streamed(first.helperPort, sessionId)).length

    const app = await reopen()
    await pause(5000)
    expect(app.helperPid, 'the same helper').toBe(first.helperPid)
    const log = await openSession(app, sessionId)
    // Everything streamed so far is there, once, and the turn is still going.
    await expect(log.getByText(/word1 word2 word3 word4 word5 /)).toHaveCount(1)
    expect((await streamed(app.helperPort, sessionId)).length).toBeGreaterThan(before)
    const seen = (await streamed(app.helperPort, sessionId)).length
    await expect.poll(async () => (await streamed(app.helperPort, sessionId)).length, { message: 'the text keeps growing' }).toBeGreaterThan(seen)
    await expect(log.getByText(/word1 word2/)).toHaveCount(1)
    const session = sessionIn(await stateOf(app.helperPort), sessionId)
    expect(session).toMatchObject({ state: 'working', pid })
    expect(isAlive(pid), 'the stub never restarted').toBe(true)
  })
})

test('T20.04 a permission prompt raised while closed is answerable after reopen (AC 2)', async () => {
  await acrossQuit(async (first, reopen) => {
    const sessionId = await start(first.helperPort, 't-onboarding', 'Check it #scenario:permission')
    await expect.poll(async () => (await liveOf(first.helperPort, sessionId)).prompts.length).toBe(1)
    const pid = sessionIn(await stateOf(first.helperPort), sessionId).pid

    const app = await reopen()
    await pause(3000)
    await app.page.goto(`${new URL(app.page.url()).origin}/projects/p-playground`)
    await expect(app.page.getByRole('region', { name: /^Waiting for you/ }).getByText('Write onboarding checklist')).toBeVisible()
    const log = await openSession(app, sessionId)
    await expect(app.page.getByRole('button', { name: 'Allow once' })).toBeVisible()
    await app.page.getByRole('button', { name: 'Allow once' }).click()
    await expect(log.getByText('I ran the tests and they pass.')).toBeVisible()
    const store = await stateOf(app.helperPort)
    expect(taskIn(store, 't-onboarding').status).toBe('review')
    expect(sessionIn(store, sessionId).pid, 'the same process answered').toBe(pid)
  })
})

test('T20.04 a turn that finished while closed shows In review with its final text (AC 4)', async () => {
  await acrossQuit(async (first, reopen) => {
    const sessionId = await start(first.helperPort, 't-login-copy', 'Fix the copy #scenario:reply')
    const app = await reopen()
    await expect.poll(async () => taskIn(await stateOf(app.helperPort), 't-login-copy').status).toBe('review')
    await app.page.goto(`${new URL(app.page.url()).origin}/projects/p-playground`)
    await expect(app.page.getByRole('region', { name: /^In review/ }).getByText('Fix login copy')).toBeVisible()
    expect(sessionIn(await stateOf(app.helperPort), sessionId).finalText).toContain('This is the fake Claude')
    await expect(await openSession(app, sessionId)).toContainText('This is the fake Claude')
  })
})

/** The numbers a counting terminal printed, from the output of a connection. */
const counted = (text: string) => [...text.matchAll(/\r\n(\d+)(?=\r\n)/g)].map((m) => Number(m[1]))

test('T20.04 terminal output while closed is replayed, and typing works (AC 3)', async () => {
  await acrossQuit(async (first, reopen) => {
    const open = (app: App) => {
      const terminal: TerminalConnection = connectTerminal('s-play-1', { baseUrl: `ws://127.0.0.1:${app.helperPort}`, token: app.helperToken })
      const state = { text: '' }
      terminal.onData((data) => (state.text += data))
      return { terminal, state }
    }
    const until = async (read: () => boolean, what: string) => {
      const deadline = Date.now() + 20_000
      while (!read()) {
        if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
        await pause(50)
      }
    }
    await switchToTerminal(first, 's-play-1')
    const before = open(first)
    before.terminal.open(100, 30)
    await until(() => hasPrompt(before.state.text), 'the prompt')
    before.terminal.send('count 60\r')
    await until(() => counted(before.state.text).includes(2), 'the first numbers')
    before.terminal.close()

    const app = await reopen()
    await pause(5000)
    const after = open(app)
    await until(() => counted(after.state.text).includes(5), 'the replayed numbers')
    const seen = Math.max(...counted(after.state.text))
    expect(seen, 'the numbers printed while the app was closed').toBeGreaterThanOrEqual(5)
    expect(counted(after.state.text).slice(0, 5)).toEqual([1, 2, 3, 4, 5])
    after.terminal.send('hello\r')
    await until(() => after.state.text.includes('echo: hello'), 'the echo of typing')
    after.terminal.close()
  })
})

test('T20.04 sessions stopped while closed show stopped, and the next message resumes the same Claude session (AC 6)', async () => {
  await acrossQuit(async (first, reopen) => {
    const sessionId = await start(first.helperPort, 't-login-copy', 'Work on it #scenario:slow')
    await waitForState(first.helperPort, sessionId, 'working')
    const { pid, claudeSessionId } = sessionIn(await stateOf(first.helperPort), sessionId)

    await first.quit()
    await askStop(pipeOf(first), 1000)
    expect(await waitForExit(first.helperPid, 15_000), 'the helper stopped').toBe(true)
    expect(await waitForExit(pid!, 15_000), 'its Claude stopped').toBe(true)
    await expect.poll(() => askHello(pipeOf(first), 500).then(() => false, () => true)).toBe(true)

    const app = await reopen()
    expect(app.helperPid, 'a new helper').not.toBe(first.helperPid)
    const store = await stateOf(app.helperPort)
    expect(sessionIn(store, sessionId)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-stop' } })
    expect(sessionIn(store, sessionId).pid).toBeUndefined()
    await app.page.goto(`${new URL(app.page.url()).origin}/projects/p-playground`)
    await expect(app.page.getByRole('region', { name: /^Waiting for you/ }).getByText(/Stopped when the background helper was stopped/)).toBeVisible()

    expect((await call(app.helperPort, `/api/sessions/${sessionId}/send`, { method: 'POST', body: { text: 'go on #scenario:reply' } })).status).toBe(200)
    await expect.poll(async () => taskIn(await stateOf(app.helperPort), 't-login-copy').status).toBe('review')
    expect(sessionIn(await stateOf(app.helperPort), sessionId).claudeSessionId).toBe(claudeSessionId)
  })
})

test('T20.04 a prompt left pending past both idle times keeps the session and the helper (AC 5, negative)', async () => {
  await acrossQuit(async (first, reopen) => {
    const sessionId = await start(first.helperPort, 't-onboarding', 'Check it #scenario:permission')
    await expect.poll(async () => (await liveOf(first.helperPort, sessionId)).prompts.length).toBe(1)
    const pid = sessionIn(await stateOf(first.helperPort), sessionId).pid
    await first.quit()
    // Three times the helper's and the chat's idle time (2 s each) with nobody connected.
    await pause(8000)
    expect(isAlive(first.helperPid), 'the helper is still up').toBe(true)
    const app = await reopen()
    expect(app.helperPid).toBe(first.helperPid)
    expect((await liveOf(app.helperPort, sessionId)).prompts).toHaveLength(1)
    expect(sessionIn(await stateOf(app.helperPort), sessionId)).toMatchObject({ state: 'waiting', pid })
    expect(isAlive(pid!), 'the stub is still running').toBe(true)
  }, { CC_HOST_IDLE_MS: '2000', CC_CHAT_IDLE_MS: '2000' })
})
