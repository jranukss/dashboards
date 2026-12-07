import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ClaudeSession, Store } from '../../shared/model.ts'
import { askHello, controlPath } from '../../server/host/control.ts'
import { processStartTime } from '../../server/host/processes.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.06: Quit and stop Claude from Settings. The fake SDK also starts the stub `claude` (CC_FAKE_SDK_PROCESS), so a working session has a real process to stop.
test.setTimeout(150_000)

const pipeOf = (app: App) => controlPath(app.dataDir, app.env)
const call = (port: number, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${port}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })
const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!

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

const launchWithStub = (extra: { root?: string; pipe?: string } = {}) => {
  const spare = tempFolder('cc-quitstop-')
  return launchApp({ store: 'default', root: extra.root, pipe: extra.pipe, env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_CHILD_PID_FILE: path.join(spare, 'child.pid') } }).then((app) => ({ app, spare }))
}

const openSettings = async (page: Page) => {
  await page.goto(`${new URL(page.url()).origin}/settings`)
  await expect(page.getByRole('button', { name: 'Quit and stop Claude' })).toBeVisible()
}

/** Resolves once the app process has exited; false when it is still there after `ms`. */
async function appExited(app: App, ms: number): Promise<boolean> {
  const proc = app.electron.process()
  const deadline = Date.now() + ms
  while (proc.exitCode === null && proc.signalCode === null) {
    if (Date.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return true
}

const helperGone = async (app: App) => (await askHello(pipeOf(app), 1000).then(() => false, () => true)) === true

test('T20.06 two working sessions: the confirm names them, Stop and quit leaves no process and starts no helper; reopening shows the reasons (AC 1, AC 2, AC 5)', async () => {
  const { app, spare } = await launchWithStub()
  let again: Awaited<ReturnType<typeof launchWithStub>> | undefined
  try {
    const first = await startSlowTask(app.helperPort, 't-login-copy')
    const second = await startSlowTask(app.helperPort, 't-onboarding')
    await openSettings(app.page)

    await app.page.getByRole('button', { name: 'Quit and stop Claude' }).click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog.getByText(/^2 Claude sessions stop now, then Command Center quits\. Their conversations are kept, and each one continues when you send it a message\./)).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

    const clicked = Date.now()
    await dialog.getByRole('button', { name: 'Stop and quit' }).click()
    // The stub ignores stdin (it runs until killed): a stop that closed stdin and waited its 3 s grace first could not be done this fast (CR20.06-03).
    expect(await waitForExit(first.pid, 15_000), 'the first stub is gone').toBe(true)
    expect(await waitForExit(second.pid, 15_000), 'the second stub is gone').toBe(true)
    expect(Date.now() - clicked, 'killed at once, with no grace period').toBeLessThan(2_900)
    expect(await appExited(app, 30_000), 'the app quit').toBe(true)
    expect(await waitForExit(second.pid, 5000), 'the second stub is gone').toBe(true)
    expect(await waitForExit(app.helperPid, 5000), 'the helper is gone').toBe(true)
    // No fresh helper (negative).
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(await helperGone(app)).toBe(true)

    // The app again on the same data: the sessions say why they stopped, and the tasks wait for Juan.
    again = await launchWithStub({ root: app.root, pipe: app.pipe })
    const store = await stateOf(again.app.helperPort)
    for (const run of [first, second]) expect(sessionIn(store, run.sessionId)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-stop' } })
    expect(store.tasks.find((t) => t.id === 't-login-copy')).toMatchObject({ status: 'waiting' })
    await expect(again.app.page.getByText('Stopped when the background helper was stopped').first()).toBeVisible({ timeout: 15_000 })
  } finally {
    await again?.app.stop()
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
    if (again) rmSync(again.spare, { recursive: true, force: true })
  }
})

test('T20.06 Cancel and Escape keep everything and focus goes back to the Settings button (AC 2)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    const run = await startSlowTask(app.helperPort, 't-login-copy')
    await openSettings(app.page)
    const button = app.page.getByRole('button', { name: 'Quit and stop Claude' })
    await button.click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog.getByText(/^1 Claude session stops now, then Command Center quits\. Its conversation is kept/)).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    await expect(button).toBeFocused()

    await button.click()
    await expect(dialog).toBeVisible()
    await app.page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(button).toBeFocused()

    // A third session starting while the dialog is open changes its body; the dialog stays (AC 4b).
    await button.click()
    await startSlowTask(app.helperPort, 't-onboarding')
    await expect(dialog.getByText(/^2 Claude sessions stop now/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()

    expect(isAlive(run.pid), 'the stub still runs').toBe(true)
    expect((await askHello(pipeOf(app), 2000)).pid, 'the same helper').toBe(app.helperPid)
    expect(sessionIn(await stateOf(app.helperPort), run.sessionId).state).toBe('working')
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.06 with nothing working it still asks: Cancel keeps everything, Stop and quit stops the helper and quits (DQ-015)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    await openSettings(app.page)
    const button = app.page.getByRole('button', { name: 'Quit and stop Claude' })
    await button.click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog.getByText('No Claude sessions are working. Command Center quits and stops the background helper.')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(await appExited(app, 500), 'Cancel keeps the app').toBe(false)
    expect((await askHello(pipeOf(app), 2000)).pid, 'and the helper').toBe(app.helperPid)

    await button.click()
    await dialog.getByRole('button', { name: 'Stop and quit' }).click()
    expect(await appExited(app, 15_000), 'the app quit').toBe(true)
    expect(await waitForExit(app.helperPid, 5000), 'the helper is gone').toBe(true)
    expect(await helperGone(app)).toBe(true)
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

/**
 * A running app with one working session and a process of its own that the helper does not own, recorded on an idle session like a `claude`
 * that cannot be ended. Stop and quit then reports it as the one that would not stop.
 */
async function withSurvivor() {
  const { app, spare } = await launchWithStub()
  const survivor = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore', windowsHide: true })
  survivor.unref()
  const run = await startSlowTask(app.helperPort, 't-login-copy')
  const startedAt = await processStartTime(survivor.pid!)
  expect(startedAt).toBeDefined()
  const file = path.join(app.dataDir, 'cc-store.json')
  const store = JSON.parse(readFileSync(file, 'utf8')) as Store
  const template = store.sessions.find((s) => s.id === run.sessionId)!
  // Hand edits are picked up by the helper (the store watches its file); this record is idle, so it adds nothing to the count.
  store.sessions.push({ ...template, id: 's-survivor', claudeSessionId: 'claude-survivor', owner: { kind: 'general' }, title: 'Survivor', state: 'idle', pid: survivor.pid!, pidStartedAt: startedAt! })
  writeFileSync(file, JSON.stringify(store))
  await expect.poll(async () => (await stateOf(app.helperPort)).sessions.some((s) => s.id === 's-survivor')).toBe(true)

  await openSettings(app.page)
  await app.page.getByRole('button', { name: 'Quit and stop Claude' }).click()
  const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
  await dialog.getByRole('button', { name: 'Stop and quit' }).click()
  // Within 14 s: the helper's 6.5 s, main's 6.5 s check, and a margin (AC 4a).
  await expect(dialog.getByRole('alert')).toHaveText("Couldn't stop everything. Try again.", { timeout: 20_000 })
  await expect(dialog.getByRole('button', { name: 'Stop and quit' })).toBeEnabled()
  expect(await appExited(app, 500), 'the app did not quit (negative)').toBe(false)
  expect(isAlive(survivor.pid!)).toBe(true)
  expect(await waitForExit(run.pid, 5000), 'what could be stopped was').toBe(true)
  const finish = async () => {
    try {
      process.kill(survivor.pid!)
    } catch {
      // Already gone.
    }
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
  return { app, dialog, survivor, finish }
}

test('T20.06 a Claude process that will not stop keeps the dialog with the error; Stop and quit tries again and quits once nothing is left (AC 4a)', async () => {
  const { app, dialog, survivor, finish } = await withSurvivor()
  try {
    process.kill(survivor.pid!)
    await dialog.getByRole('button', { name: 'Stop and quit' }).click()
    expect(await appExited(app, 30_000), 'the app quit once nothing was left').toBe(true)
  } finally {
    await finish()
  }
})

test('T20.06 Cancel after a failed stop leaves the app running: the helper that was stopped is started again (AC 4a)', async () => {
  const { app, dialog, finish } = await withSurvivor()
  try {
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    await expect.poll(async () => (await askHello(pipeOf(app), 1000).catch(() => undefined))?.pid, { timeout: 20_000 }).not.toBe(app.helperPid)
    expect(await appExited(app, 500), 'the app is still running').toBe(false)
    await expect(app.page.getByRole('button', { name: 'Quit and stop Claude' })).toBeVisible({ timeout: 20_000 })
  } finally {
    await finish()
  }
})

test('T16.27 at 360 px the Quit and stop Claude confirm is a bottom sheet whose two buttons sit side by side; Cancel keeps everything (BUG-116, AC 1)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(360, 760))
    await expect.poll(() => app.page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(360)
    await openSettings(app.page)
    await app.page.getByRole('button', { name: 'Quit and stop Claude' }).click()
    const dialog = app.page.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    await expect(dialog).toBeVisible()
    // The dialog fades in; measure it at rest.
    await app.page.waitForTimeout(400)
    const rows = await dialog.locator('.cc-dialog__foot').evaluate((foot) => {
      const style = getComputedStyle(foot)
      const box = foot.getBoundingClientRect()
      const left = box.left + parseFloat(style.paddingLeft)
      const right = box.right - parseFloat(style.paddingRight)
      return [...foot.querySelectorAll('.cc-btn')].map((b) => {
        const r = b.getBoundingClientRect()
        return { label: b.textContent, left: r.left - left, right: right - r.right, top: r.top, width: r.width, height: r.height }
      })
    })
    expect(rows.map((r) => r.label)).toEqual(['Cancel', 'Stop and quit'])
    expect(Math.abs(rows[0]!.left), 'Cancel starts at the left edge').toBeLessThanOrEqual(1)
    expect(Math.abs(rows[1]!.right), 'Stop and quit ends at the right edge').toBeLessThanOrEqual(1)
    expect(Math.abs(rows[0]!.top - rows[1]!.top), 'one row').toBeLessThanOrEqual(1)
    expect(Math.abs(rows[0]!.width - rows[1]!.width), 'equal widths').toBeLessThanOrEqual(1)
    for (const r of rows) expect(r.height).toBeGreaterThanOrEqual(44)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect((await askHello(pipeOf(app), 2000)).pid, 'the same helper').toBe(app.helperPid)
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})
