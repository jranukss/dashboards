import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import electronPath from 'electron'
import { expect, test } from '@playwright/test'
import type { ChatItem } from '../../shared/chat.ts'
import type { ClaudeSession, Store } from '../../shared/model.ts'
import { askHello, controlPath } from '../../server/host/control.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive } from './launchEnv.ts'

// T20.08 (Windows): the tray icon and closing the window. The tray is the OS's, so the specs drive it through the test seam `globalThis.__ccTray` (CC_TEST=1),
// which runs the same wrapped handlers the menu calls; a real click on the icon is a QA step. The fake SDK also starts the stub `claude`, so a session has a real pid.
test.setTimeout(120_000)

const APP_ROOT = path.resolve(import.meta.dirname, '..', '..')
const call = (port: number, route: string) => fetch(`http://127.0.0.1:${port}${route}`, { headers: { origin: `http://127.0.0.1:${port}` } })
const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The streamed text of the session's turn, from the helper's live answer. */
const streamed = async (port: number, sessionId: string) => {
  const live = (await (await call(port, `/api/sessions/${sessionId}/live`)).json()) as { turn?: { items: ChatItem[] } }
  const item = live.turn?.items.find((i) => i.kind === 'claude')
  return item && 'text' in item ? item.text : ''
}

async function launchWithStub() {
  const spare = tempFolder('cc-tray-')
  const app = await launchApp({ store: 'default', env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_CHILD_PID_FILE: path.join(spare, 'child.pid') } })
  return { app, spare }
}

/** Starts a session that streams for a minute: the stub is its `claude`, so it has a pid. */
async function startStreaming(app: App) {
  const created = await fetch(`http://127.0.0.1:${app.helperPort}/api/sessions`, {
    method: 'POST',
    headers: { origin: `http://127.0.0.1:${app.helperPort}`, 'content-type': 'application/json' },
    body: JSON.stringify({ owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Fix the copy #long-ms:60000 #scenario:long' }),
  })
  expect(created.status, await created.clone().text()).toBe(201)
  const { sessionId } = (await created.json()) as { sessionId: string }
  await expect
    .poll(async () => {
      const session = sessionIn(await stateOf(app.helperPort), sessionId)
      return session.state === 'working' && session.pid !== undefined
    })
    .toBe(true)
  await expect.poll(() => streamed(app.helperPort, sessionId)).toContain('word2 ')
  return { sessionId, pid: sessionIn(await stateOf(app.helperPort), sessionId).pid! }
}

/** Runs a test body on an app with the stub, and stops it and removes the spare folder after. */
async function withApp(body: (app: App) => Promise<void>) {
  const { app, spare } = await launchWithStub()
  try {
    await body(app)
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
}

type Seam = { labels(): string[]; click(label: string): void; isAlive(): boolean }
const labels = (app: App) => app.electron.evaluate(() => (globalThis as unknown as { __ccTray: Seam }).__ccTray.labels())
const trayClick = (app: App, label: string) => app.electron.evaluate((_e, name) => (globalThis as unknown as { __ccTray: Seam }).__ccTray.click(name), label)
const trayAlive = (app: App) => app.electron.evaluate(() => (globalThis as unknown as { __ccTray: Seam }).__ccTray.isAlive())

/** Resolves once the app process has exited; false when it is still there after `ms`. */
async function appExited(app: App, ms: number): Promise<boolean> {
  const proc = app.electron.process()
  const deadline = Date.now() + ms
  while (proc.exitCode === null && proc.signalCode === null) {
    if (Date.now() > deadline) return false
    await pause(100)
  }
  return true
}

const windowState = (app: App) => app.electron.evaluate(({ BrowserWindow }) => ({ windows: BrowserWindow.getAllWindows().length, minimized: BrowserWindow.getAllWindows()[0]?.isMinimized() ?? false, visible: BrowserWindow.getAllWindows()[0]?.isVisible() ?? false }))

test('T20.08 the tray has the menu Open, separator, Quit and stop Claude…, Quit and no status row (AC 1)', async () => {
  // The empty store has nothing waiting or working, so T20.09's status row is not there (the default store has two waiting tasks).
  const app = await launchApp({ store: 'empty' })
  try {
    expect(await labels(app)).toEqual(['Open Command Center', '-', 'Quit and stop Claude…', 'Quit'])
    expect(await trayAlive(app)).toBe(true)
  } finally {
    await app.stop()
  }
})

test('T20.08 closing the window quits the app; the helper and session keep running (AC 2)', async () => {
  await withApp(async (app) => {
    const { sessionId, pid } = await startStreaming(app)
    const before = (await streamed(app.helperPort, sessionId)).length
    await app.page.close()
    expect(await appExited(app, 30_000), 'the app exited with the window').toBe(true)
    expect(isAlive(app.helperPid), 'the helper is still there').toBe(true)
    expect(sessionIn(await stateOf(app.helperPort), sessionId)).toMatchObject({ state: 'working', pid })
    expect(isAlive(pid), 'the stub claude is still there').toBe(true)
    await expect.poll(async () => (await streamed(app.helperPort, sessionId)).length, { message: 'the session is still streaming' }).toBeGreaterThan(before)
  })
})

test('T20.08 Open restores a minimised window; a second launch adds no instance (AC 4)', async () => {
  await withApp(async (app) => {
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
    await expect.poll(async () => (await windowState(app)).minimized).toBe(true)
    await trayClick(app, 'Open Command Center')
    await expect.poll(async () => (await windowState(app)).minimized).toBe(false)
    expect(await windowState(app)).toMatchObject({ windows: 1, visible: true })

    // A second launch on the same user-data folder meets the lock: it exits by itself, and the first window comes forward.
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
    await expect.poll(async () => (await windowState(app)).minimized).toBe(true)
    const second = spawn(electronPath as unknown as string, [`--user-data-dir=${path.join(app.root, 'user-data')}`, APP_ROOT], { env: app.env, stdio: 'ignore', windowsHide: true })
    const exited = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => (second.kill(), resolve(null)), 30_000)
      second.once('exit', (code) => (clearTimeout(timer), resolve(code)))
    })
    expect(exited, 'the second launch exited on its own').not.toBeNull()
    await expect.poll(async () => (await windowState(app)).minimized).toBe(false)
    expect(await windowState(app)).toMatchObject({ windows: 1 })
    expect(await trayAlive(app)).toBe(true)
    expect(((await askHello(controlPath(app.dataDir, app.env), 2000)) as { pid: number }).pid, 'no second helper').toBe(app.helperPid)
  })
})

test('T20.08 Quit leaves the helper and its session (AC 6)', async () => {
  await withApp(async (app) => {
    const { sessionId, pid } = await startStreaming(app)
    // The app ends while the call runs: the call may never answer.
    await trayClick(app, 'Quit').catch(() => undefined)
    expect(await appExited(app, 30_000), 'the app exited').toBe(true)
    expect(isAlive(app.helperPid)).toBe(true)
    expect(sessionIn(await stateOf(app.helperPort), sessionId)).toMatchObject({ state: 'working', pid })
    expect(isAlive(pid)).toBe(true)
  })
})

test('T20.08 Quit and stop with a working session shows the confirm with focus on Cancel; Cancel keeps it working (AC 7)', async () => {
  await withApp(async (app) => {
    const { sessionId, pid } = await startStreaming(app)
    await trayClick(app, 'Quit and stop Claude…')
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog.getByText(/^1 Claude session stops now/)).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(sessionIn(await stateOf(app.helperPort), sessionId)).toMatchObject({ state: 'working', pid })
    expect(isAlive(pid)).toBe(true)
    expect(await appExited(app, 500)).toBe(false)
  })
})

test('T20.08 Quit and stop with nothing working asks too, with the none-working body (AC 7)', async () => {
  await withApp(async (app) => {
    await trayClick(app, 'Quit and stop Claude…')
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    expect(await appExited(app, 500)).toBe(false)
  })
})

test('T20.08 the helper killed with the window open comes back within 3 s and the tray stays (AC 8)', async () => {
  await withApp(async (app) => {
    const killedAt = Date.now()
    process.kill(app.helperPid)
    const pipe = controlPath(app.dataDir, app.env)
    for (;;) {
      const found = await askHello(pipe, 1000).catch(() => undefined)
      if (found && found.pid !== app.helperPid) break
      if (Date.now() - killedAt > 10_000) throw new Error('no new helper within 10 s')
      await pause(50)
    }
    const backAfter = Date.now() - killedAt
    expect(backAfter, `the helper was back after ${backAfter} ms`).toBeLessThan(3000)
    expect(await trayAlive(app)).toBe(true)
  })
})
