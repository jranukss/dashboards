import { expect, test } from '@playwright/test'
import type { ClaudeSession, Store } from '../../shared/model.ts'
import { askHello, controlPath } from '../../server/host/control.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.09 (Windows): the tray shows when Claude needs Juan. The tray is the OS's, so the specs read it through the test seam `globalThis.__ccTray` (CC_TEST=1: the image
// name, tooltip and menu labels) and drive the window through Electron's own BrowserWindow, which is what the OS does to it when Juan minimises or clicks away.
test.setTimeout(120_000)

const call = (port: number, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${port}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })
const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!

/** A session without a task (or a project's, with `owner`); the prompt's `#scenario:` picks what the fake SDK does. */
async function start(app: App, prompt: string, title = 'Tray check', owner: object = { kind: 'general' }) {
  const created = await call(app.helperPort, '/api/sessions', { method: 'POST', body: { owner, title, prompt } })
  expect(created.status, await created.clone().text()).toBe(201)
  return ((await created.json()) as { sessionId: string }).sessionId
}

const stateOfSession = async (app: App, sessionId: string) => sessionIn(await stateOf(app.helperPort), sessionId).state

type Seam = { labels(): string[]; image(): string; tooltip(): string }
const tray = (app: App) =>
  app.electron.evaluate(() => {
    const seam = (globalThis as unknown as { __ccTray: Seam }).__ccTray
    return { image: seam.image(), tooltip: seam.tooltip(), labels: seam.labels() }
  })

const PLAIN = { image: 'tray.ico', tooltip: 'Command Center' }
const ATTENTION = 'tray-attention.ico'

/** The window as the OS leaves it: minimised, shown with the focus, or shown without it. */
const windowDo = (app: App, what: 'minimize' | 'restore-focus' | 'cover' | 'uncover') =>
  app.electron.evaluate(({ BrowserWindow }, action) => {
    const [win] = BrowserWindow.getAllWindows()
    if (action === 'minimize') win.minimize()
    if (action === 'restore-focus') {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
    // Shown but not focused, as when another app's window is in front.
    if (action === 'cover') {
      win.hide()
      win.showInactive()
    }
    if (action === 'uncover') win.focus()
  }, what)
const windowFocused = (app: App) => app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused())

/** Brings the window to the front with the focus and waits until Electron says so. */
async function focusWindow(app: App) {
  await windowDo(app, 'restore-focus')
  await expect.poll(() => windowFocused(app), { message: 'the window has the focus' }).toBe(true)
}

async function withApp(body: (app: App) => Promise<void>, { store = 'empty', env = {} }: { store?: 'default' | 'empty'; env?: Record<string, string> } = {}) {
  const app = await launchApp({ store, env })
  try {
    await body(app)
  } finally {
    await app.stop()
  }
}

/** What Home's header says it is waiting on (C-HOME-1), as a number. */
async function homeCount(app: App) {
  await app.page.goto(`${new URL(app.page.url()).origin}/`)
  const text = await app.page.getByText(/Claude is waiting for you in \d+ sessions?|Nothing needs you right now/).first().innerText()
  return Number(/\d+/.exec(text)?.[0] ?? 0)
}

const answerFirstPrompt = async (app: App, sessionId: string) => {
  let promptId: string | undefined
  await expect
    .poll(async () => {
      const live = (await (await call(app.helperPort, `/api/sessions/${sessionId}/live`)).json()) as { prompts: { promptId: string }[] }
      promptId = live.prompts[0]?.promptId
      return promptId
    })
    .toBeTruthy()
  const answered = await call(app.helperPort, `/api/sessions/${sessionId}/prompts/${promptId}`, { method: 'POST', body: { reply: { allow: 'once' } } })
  expect(answered.status).toBe(200)
}

const REST_MENU = ['Open Command Center', '-', 'Quit and stop Claude…', 'Quit']
const withRow = (row: string) => [row, '-', ...REST_MENU]

test('T20.09 a permission prompt with the window minimised shows attention and the row; answering from the restored window clears it (AC 1, AC 2)', async () => {
  await withApp(async (app) => {
    expect(await tray(app)).toMatchObject({ ...PLAIN, labels: REST_MENU })
    await windowDo(app, 'minimize')
    const sessionId = await start(app, 'Check it #scenario:permission')
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ image: ATTENTION, tooltip: 'Command Center · 1 waiting for you', labels: withRow('1 waiting for you') })

    await focusWindow(app)
    await answerFirstPrompt(app, sessionId)
    await expect.poll(() => stateOfSession(app, sessionId)).not.toBe('waiting')
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ ...PLAIN, labels: REST_MENU })
  })
})

test("T20.09 the tray's number equals Home's header count with mixed waiting items (AC 1a)", async () => {
  // The default store already has two waiting tasks; a project session and a task-less one wait on top of them.
  await withApp(
    async (app) => {
      await start(app, 'One #scenario:permission', 'First waiting', { kind: 'project', projectId: 'p-playground' })
      await start(app, 'Two #scenario:permission', 'Second waiting')
      await expect.poll(() => homeCount(app), { timeout: 15_000 }).toBe(4)
      await windowDo(app, 'minimize')
      await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ tooltip: 'Command Center · 4 waiting for you', labels: withRow('4 waiting for you') })
    },
    { store: 'default' },
  )
})

test('T20.09 a turn that finishes while minimised shows attention and no number until the window is restored and focused (AC 3)', async () => {
  await withApp(async (app) => {
    await windowDo(app, 'minimize')
    const sessionId = await start(app, 'Fix it #scenario:reply')
    await expect.poll(() => stateOfSession(app, sessionId)).toBe('idle')
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ image: ATTENTION, tooltip: 'Command Center · Claude finished', labels: withRow('Claude finished') })
    await focusWindow(app)
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ ...PLAIN, labels: REST_MENU })
  })
})

test('T20.09 a turn that finishes while the window is visible but unfocused shows attention until it has the focus; focused, it stays plain (AC 3a, AC 4)', async () => {
  await withApp(async (app) => {
    // Focused: a finished turn is something Juan can see.
    await focusWindow(app)
    const seen = await start(app, 'Fix it #scenario:reply', 'Seen')
    await expect.poll(() => stateOfSession(app, seen)).toBe('idle')
    await app.page.waitForTimeout(1_000)
    expect(await tray(app), 'no attention for something Juan can see').toMatchObject({ ...PLAIN, labels: REST_MENU })

    await windowDo(app, 'cover')
    await expect.poll(() => windowFocused(app)).toBe(false)
    const unseen = await start(app, 'Fix it again #scenario:reply', 'Unseen')
    await expect.poll(() => stateOfSession(app, unseen)).toBe('idle')
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ image: ATTENTION, tooltip: 'Command Center · Claude finished' })

    // Shown (it already is) without the focus: it stays; with the focus: plain.
    await windowDo(app, 'cover')
    await app.page.waitForTimeout(500)
    expect((await tray(app)).image).toBe(ATTENTION)
    await windowDo(app, 'uncover')
    await expect.poll(() => windowFocused(app)).toBe(true)
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ ...PLAIN, labels: REST_MENU })
  })
})

test('T20.09 one session working alone leaves the icon plain and shows the working row (AC 4a)', async () => {
  await withApp(async (app) => {
    await windowDo(app, 'minimize')
    const sessionId = await start(app, 'Take your time #scenario:slow', 'Slow one')
    await expect.poll(() => stateOfSession(app, sessionId)).toBe('working')
    await expect.poll(() => tray(app), { timeout: 5_000 }).toMatchObject({ ...PLAIN, labels: withRow('1 Claude session working') })
    await start(app, 'Another #scenario:slow', 'Slow two')
    await expect.poll(async () => (await tray(app)).labels[0], { timeout: 5_000 }).toBe('2 Claude sessions working')
    await call(app.helperPort, `/api/sessions/${sessionId}/interrupt`, { method: 'POST' })
  })
})

test('T20.09 a helper that exits when idle is not restarted, and the icon is plain (AC 5, AC 8)', async () => {
  await withApp(
    async (app) => {
      const pipe = controlPath(app.dataDir, app.env)
      // The page is the helper's one client; with it gone and nothing running, the helper ends itself after its idle time. The tray's own subscription keeps nothing alive.
      await app.page.goto('about:blank')
      expect(await waitForExit(app.helperPid, 20_000), 'the idle helper exits').toBe(true)
      await app.page.waitForTimeout(3_000)
      await expect(askHello(pipe, 500)).rejects.toMatchObject({ kind: 'absent' })
      expect(isAlive(app.helperPid)).toBe(false)
      expect(await tray(app)).toMatchObject(PLAIN)
    },
    { env: { CC_HOST_IDLE_MS: '2000' } },
  )
})
