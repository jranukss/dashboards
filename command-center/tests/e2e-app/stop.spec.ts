import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { askHello, controlPath } from '../../server/host/control.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.03: Stop background helper in Settings, and the update banner for a helper of another version (`CC_HOST_VERSION_OVERRIDE` makes the
// helper report one). The fake SDK also starts the stub `claude` (CC_FAKE_SDK_PROCESS), so a working session has a process to stop.
test.setTimeout(120_000)

const pipeOf = (app: App) => controlPath(app.dataDir, app.env)
const call = (port: number, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${port}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })
const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!
const taskIn = (store: Store, id: string) => store.tasks.find((t: Task) => t.id === id)!

/** The helper that answers on this app's pipe; its port changes with every restart. */
const helloNow = (app: App) => askHello(pipeOf(app), 1000)

async function newHelper(app: App, oldPid: number, ms: number) {
  const deadline = Date.now() + ms
  for (;;) {
    const found = await helloNow(app).catch(() => undefined)
    if (found && found.pid !== oldPid) return found
    if (Date.now() > deadline) throw new Error(`no new helper within ${ms} ms`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

async function startSlowTask(port: number, taskId: string) {
  const created = await call(port, '/api/sessions', { method: 'POST', body: { owner: { kind: 'task', taskId }, prompt: 'Work on it #scenario:slow' } })
  expect(created.status, await created.clone().text()).toBe(201)
  const { sessionId } = (await created.json()) as { sessionId: string }
  await expect
    .poll(async () => {
      const session = sessionIn(await stateOf(port), sessionId)
      return session.state === 'working' && session.pid !== undefined
    })
    .toBe(true)
  return { sessionId, pid: sessionIn(await stateOf(port), sessionId).pid! }
}

const launchWithStub = (extra: { root?: string; pipe?: string; env?: NodeJS.ProcessEnv } = {}) => {
  const spare = tempFolder('cc-stop-')
  return launchApp({ store: 'default', root: extra.root, pipe: extra.pipe, env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_CHILD_PID_FILE: path.join(spare, 'child.pid'), ...extra.env } }).then((app) => ({ app, spare }))
}

const openSettings = async (page: Page) => {
  await page.goto(`${new URL(page.url()).origin}/settings`)
  await expect(page.getByRole('button', { name: 'Stop background helper' })).toBeVisible()
}

test('T20.03 Stop background helper: Cancel keeps the sessions; Stop helper ends them, marks only the working tasks and starts a fresh helper (AC 1, AC 1a, AC 2)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    const first = await startSlowTask(app.helperPort, 't-login-copy')
    const second = await startSlowTask(app.helperPort, 't-onboarding')
    await openSettings(app.page)

    await app.page.getByRole('button', { name: 'Stop background helper' }).click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Stop the background helper?' })
    await expect(dialog.getByText('2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

    // Cancel: nothing stops (AC 2).
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(isAlive(first.pid) && isAlive(second.pid)).toBe(true)
    expect((await helloNow(app)).pid).toBe(app.helperPid)

    await app.page.getByRole('button', { name: 'Stop background helper' }).click()
    await app.page.getByRole('alertdialog').getByRole('button', { name: 'Stop helper' }).click()

    const fresh = await newHelper(app, app.helperPid, 10_000)
    expect(await waitForExit(first.pid, 5000), 'the first stub is gone').toBe(true)
    expect(await waitForExit(second.pid, 5000), 'the second stub is gone').toBe(true)
    expect(await waitForExit(app.helperPid, 5000), 'the old helper is gone').toBe(true)

    const store = await stateOf(fresh.port)
    for (const [taskId, run] of [['t-login-copy', first], ['t-onboarding', second]] as const) {
      expect(sessionIn(store, run.sessionId)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-stop' } })
      expect(taskIn(store, taskId)).toMatchObject({ status: 'waiting', session: { stopped: { by: 'helper-stop' } } })
    }
    // A task that was In review is not touched (negative).
    expect(taskIn(store, 't-review-1').status).toBe('review')
    expect(taskIn(store, 't-review-1').session?.stopped).toBeUndefined()

    await expect(app.page.getByText('Background helper restarted. 2 Claude sessions were stopped.')).toBeVisible({ timeout: 15_000 })
    expect(new URL(app.page.url()).port).toBe(String(fresh.port))
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.11 a working session stopped by Stop background helper shows C-CHAT-9 and no Stopped by you; Stop in the next turn shows it (AC 1, AC 4)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    const created = await call(app.helperPort, '/api/sessions', { method: 'POST', body: { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Go #scenario:slow' } })
    expect(created.status, await created.clone().text()).toBe(201)
    const { sessionId } = (await created.json()) as { sessionId: string }
    await expect.poll(async () => sessionIn(await stateOf(app.helperPort), sessionId).state).toBe('working')

    await openSettings(app.page)
    await app.page.getByRole('button', { name: 'Stop background helper' }).click()
    await app.page.getByRole('alertdialog').getByRole('button', { name: 'Stop helper' }).click()
    const fresh = await newHelper(app, app.helperPid, 10_000)
    await expect.poll(() => new URL(app.page.url()).port, { timeout: 15_000 }).toBe(String(fresh.port))

    await app.page.goto(`http://127.0.0.1:${fresh.port}/sessions/${sessionId}`)
    const log = app.page.getByRole('log', { name: 'Session messages' })
    await expect(log.getByText('Stopped when the background helper was stopped. Send a message to continue.')).toBeVisible()
    await expect(log.getByText('Stopped by you.')).toHaveCount(0)

    // The next turn is Juan's: its Stop says so, and the helper's reason leaves with the new turn.
    const box = app.page.getByRole('textbox', { name: 'Message to Claude' })
    await box.fill('Again #scenario:slow')
    await box.press('Enter')
    await app.page.getByRole('button', { name: 'Stop' }).click()
    await expect(log.getByText('Stopped by you. Send a message to continue.')).toBeVisible()
    await expect(log.getByText('Stopped when the background helper was stopped.')).toHaveCount(0)
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.03 Stop background helper with nothing working asks nothing and restarts the helper (AC 2a)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    await openSettings(app.page)
    await app.page.getByRole('button', { name: 'Stop background helper' }).click()
    await expect(app.page.getByRole('alertdialog')).toBeHidden()
    const fresh = await newHelper(app, app.helperPid, 10_000)
    await expect(app.page.getByText('Background helper restarted.', { exact: true })).toBeVisible({ timeout: 15_000 })
    expect(new URL(app.page.url()).port).toBe(String(fresh.port))
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.03 two quick clicks on Stop background helper restart once and the window stays on Settings (QAT20.03-01)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    await openSettings(app.page)
    await app.page.getByRole('button', { name: 'Stop background helper' }).dblclick({ delay: 0 })
    const fresh = await newHelper(app, app.helperPid, 10_000)
    await expect(app.page.getByText('Background helper restarted.', { exact: true })).toBeVisible({ timeout: 15_000 })
    await expect(app.page.getByRole('button', { name: 'Stop background helper' })).toBeVisible()
    expect(new URL(app.page.url()).pathname).toBe('/settings')
    expect(new URL(app.page.url()).port).toBe(String(fresh.port))
    // One restart: one stop, and no second helper that gave up because the first was still starting.
    const log = readFileSync(path.join(app.dataDir, 'logs', 'host.log'), 'utf8')
    expect(log.match(/stop requested/g)).toHaveLength(1)
    expect(log).not.toContain('another helper is running')
    expect((await helloNow(app)).pid).toBe(fresh.pid)
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.03 a busy helper of another version is adopted with the banner; Restart now has its own confirm; Cancel restarts nothing (AC 4)', async () => {
  const old = await launchWithStub({ env: { CC_HOST_VERSION_OVERRIDE: '0.0.1' } })
  let app: App | undefined
  try {
    const run = await startSlowTask(old.app.helperPort, 't-login-copy')
    await old.app.quit()

    // The new app is a different version from the helper: the helper is busy, so it is kept and the banner offers the restart.
    const next = await launchWithStub({ root: old.app.root, pipe: old.app.pipe, env: { CC_HOST_VERSION_OVERRIDE: '' } })
    app = next.app
    expect(app.helperPid, 'the busy helper is adopted').toBe(old.app.helperPid)
    const banner = app.page.getByRole('status').filter({ hasText: 'Command Center was updated.' })
    await expect(banner).toContainText('Claude is still working in 1 session on the old version.')
    await expect(banner.getByRole('button', { name: 'Restart now' })).toBeVisible()
    await expect(banner.getByRole('button', { name: 'Close' })).toHaveCount(0)

    await banner.getByRole('button', { name: 'Restart now' }).click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Restart the background helper?' })
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(isAlive(run.pid), 'Cancel restarts nothing').toBe(true)
    expect((await helloNow(app)).pid).toBe(old.app.helperPid)

    await banner.getByRole('button', { name: 'Restart now' }).click()
    await app.page.getByRole('alertdialog').getByRole('button', { name: 'Restart helper' }).click()
    await newHelper(app, old.app.helperPid, 10_000)
    expect(await waitForExit(run.pid, 5000)).toBe(true)
    await expect(app.page.getByText('Background helper restarted. 1 Claude session was stopped.')).toBeVisible({ timeout: 15_000 })
    await expect(app.page.getByText('Command Center was updated.')).toBeHidden()
    rmSync(next.spare, { recursive: true, force: true })
  } finally {
    await app?.stop()
    await old.app.stop()
    rmSync(old.spare, { recursive: true, force: true })
  }
})
