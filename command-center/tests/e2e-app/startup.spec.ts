import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { askHello, controlPath } from '../../server/host/control.ts'
import { tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'

// T20.05: the whole-window helper pages. They are files of the app, so they show when the helper that serves the normal page is not there.
// `CC_HOST_FAIL_START=1` makes the helper exit at once while the file `fail-start` is in the data folder; deleting the file removes the cause.
test.setTimeout(120_000)

const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

const CANT_START = 'Command Center couldn’t start its background helper'
const CANT_TELL = 'Command Center can’t reach its background helper'
const KEEPS_STOPPING = 'The background helper keeps stopping'

const pipeOf = (app: App) => controlPath(app.dataDir, app.env)
const hello = (app: App) => askHello(pipeOf(app), 1000)
const logPathOf = (app: App) => path.join(app.dataDir, 'logs', 'host.log')

/** An app whose helper cannot start: the window shows the "couldn't start" page. */
async function launchBroken() {
  const root = tempFolder('cc-startup-')
  mkdirSync(path.join(root, 'data'), { recursive: true })
  const flag = path.join(root, 'data', 'fail-start')
  writeFileSync(flag, '')
  const app = await launchApp({ store: 'default', root, helper: false, env: { CC_HOST_FAIL_START: '1' } })
  return { app, root, flag }
}

async function stopAndClean(app: App, root: string) {
  try {
    await app.stop()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

const isFilePage = (page: Page) => page.url().startsWith('file:')

test('T20.05 the helper cannot start: the page says so with the reason and the log path, Try again is focused, there is no sidebar; Try again with the cause still there shows busy, then the new reason, and starts no helper (AC 1, AC 3)', async () => {
  const { app, root } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    expect(isFilePage(page)).toBe(true)
    expect(new URL(page.url()).searchParams.get('state')).toBe('cant-start')
    // The reason and the log path never travel in the URL.
    expect(decodeURIComponent(page.url())).not.toContain('host.log')
    await expect(page.getByText(`Details are in ${logPathOf(app)}.`)).toBeVisible()
    await expect(page.getByText(/^It exited with code 1\./)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('heading')).toHaveCount(1)

    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('status')).toHaveText('Starting the background helper again…')
    await expect(page.getByRole('button', { name: 'Try again' })).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 })
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible()
    await expect(page.getByText(/^It exited with code 1\./)).toBeVisible()
    expect(isFilePage(page)).toBe(true)
    // Negative: the failed attempt left no helper behind.
    await expect(hello(app)).rejects.toThrow()
    // T20.14: host.log says which helper the app started and how it ended, after the helper's own line, and never the token.
    const log = readFileSync(logPathOf(app), 'utf8')
    expect(log).toMatch(/cannot start: fail-start is set[\s\S]*\[app\] the app started a helper \(pid \d+\); it exited with code 1 before it answered/)
    const tokenFile = path.join(app.dataDir, 'helper.token')
    if (existsSync(tokenFile)) expect(log).not.toContain(readFileSync(tokenFile, 'utf8').trim())
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.05 Try again with the cause removed loads the app on the helper origin, and the helper page is gone (AC 2, AC 6)', async () => {
  const { app, root, flag } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    // Only the helper page has the bridge for it.
    expect(await page.evaluate(() => typeof (window as unknown as { cc: { startup?: unknown } }).cc.startup)).toBe('object')
    rmSync(flag)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible({ timeout: 30_000 })
    const found = await hello(app)
    expect(new URL(page.url()).origin).toBe(`http://127.0.0.1:${found.port}`)
    // The helper's page cannot ask for a retry: no `startup` on its bridge (and main refuses the channel again, see electron/ipc/startup.test.ts).
    expect(await page.evaluate(() => typeof (window as unknown as { cc: { startup?: unknown } }).cc.startup)).toBe('undefined')
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.05 Copy log path puts the log path on the clipboard and says "Copied path" (AC 5)', async () => {
  const { app, root } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    await app.electron.evaluate(({ clipboard }) => clipboard.writeText('before'))
    await page.getByRole('button', { name: 'Copy log path' }).click()
    await expect(page.getByRole('status')).toHaveText('Copied path')
    expect(await app.electron.evaluate(({ clipboard }) => clipboard.readText())).toBe(logPathOf(app))
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.05 the helper dies 4 times in a minute: "keeps stopping" shows, and Try again brings the app back (AC 4)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    let pid = app.helperPid
    for (let death = 1; death <= 4; death++) {
      process.kill(pid)
      if (death === 4) break
      pid = await newHelperPid(app, pid)
    }
    await expect(page.getByRole('heading', { level: 1, name: KEEPS_STOPPING })).toBeVisible({ timeout: 20_000 })
    expect(new URL(page.url()).searchParams.get('state')).toBe('keeps-stopping')
    await expect(page.getByText(/^It stopped 3 times in a minute, so Command Center stopped restarting it\. Details are in /)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible({ timeout: 30_000 })
    expect((await hello(app)).pid).not.toBe(pid)
  } finally {
    await app.stop()
  }
})

/** Waits for a helper other than `oldPid` to answer hello. */
async function newHelperPid(app: App, oldPid: number) {
  const deadline = Date.now() + 30_000
  for (;;) {
    const found = await hello(app).catch(() => undefined)
    if (found && found.pid !== oldPid) return found.pid
    if (Date.now() > deadline) throw new Error('no new helper within 30 s')
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

test('T20.05 a pipe that does not answer is "can\'t tell", not "dead": the page says so and no helper is started; Try again once it is free starts one (AC 4, negative)', async () => {
  const root = tempFolder('cc-startup-')
  const pipe = `e2e-tell-${process.pid}-${Date.now()}`
  mkdirSync(path.join(root, 'data'), { recursive: true })
  // Something owns the control pipe and never answers hello.
  const sockets = new Set<import('node:net').Socket>()
  const squatter = createServer((socket) => void sockets.add(socket))
  await new Promise<void>((resolve) => squatter.listen(controlPath(path.join(root, 'data'), { CC_HOST_PIPE: pipe }), resolve))
  let app: App | undefined
  try {
    app = await launchApp({ store: 'default', root, pipe, helper: false })
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_TELL })).toBeVisible({ timeout: 30_000 })
    expect(new URL(page.url()).searchParams.get('state')).toBe('cant-tell')
    await expect(page.getByText(/Command Center didn’t start a second one, so nothing runs twice\. Details are in /)).toBeVisible()
    // Release the pipe: nothing was started, so nothing answers on it.
    for (const socket of sockets) socket.destroy()
    await new Promise((resolve) => squatter.close(resolve))
    await expect(hello(app)).rejects.toThrow()
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible({ timeout: 30_000 })
  } finally {
    for (const socket of sockets) socket.destroy()
    squatter.close()
    if (app) await stopAndClean(app, root)
    else rmSync(root, { recursive: true, force: true })
  }
})

test('T20.05 the page loads no network resource: every resource is a file of the app and the policy is default-src self and file (AC 7, negative)', async () => {
  const { app, root } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    // Main records every request the window makes from now on; the page is loaded again to see them all.
    await app.electron.evaluate(({ session }) => {
      const seen: string[] = ((globalThis as { __requests?: string[] }).__requests = [])
      session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
        seen.push(details.url)
        callback({})
      })
    })
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible()
    const loaded = await app.electron.evaluate(() => (globalThis as { __requests?: string[] }).__requests ?? [])
    expect(loaded.length).toBeGreaterThan(2)
    expect(loaded.filter((name) => !name.startsWith('file:'))).toEqual([])
    expect(loaded.some((name) => /\.woff2$/.test(name))).toBe(true)
    expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toBe("default-src 'self' file:")
    expect(await page.evaluate(() => [...document.querySelectorAll('[src], [href]')].map((el) => el.getAttribute('src') ?? el.getAttribute('href')).filter((url) => /^(https?:)?\/\//.test(url ?? '')))).toEqual([])
    // The fonts that were asked for arrived: the page is not in a fallback face.
    expect(await page.evaluate(() => document.fonts.check('16px "Geist Variable"'))).toBe(true)
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.05 the page has no axe violations in each state, light and dark, and does not scroll sideways at 360 px (AC 8)', async () => {
  const { app, root } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    await page.evaluate(AXE_SOURCE)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme)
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
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(360, 700))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(360)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  } finally {
    await stopAndClean(app, root)
  }
})

/** A local page the window could be sent to, and a record of what main's browser opener was asked to open (nothing opens on the machine). */
async function withLocalPage(app: App, run: (url: string, opened: () => Promise<string[]>) => Promise<void>) {
  const server = createHttpServer((_request, response) => void response.end('<title>elsewhere</title>'))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await app.electron.evaluate(({ shell }) => {
      const opened: string[] = ((globalThis as { __opened?: string[] }).__opened = [])
      shell.openExternal = async (url: string) => void opened.push(url)
    })
    const { port } = server.address() as import('node:net').AddressInfo
    await run(`http://127.0.0.1:${port}/`, () => app.electron.evaluate(() => (globalThis as { __opened?: string[] }).__opened ?? []))
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

/**
 * The page tries to leave: the window stays on the same page, a web address goes to the opener and nothing else does (T20.16, BUG-129).
 * Playwright keeps waiting for a navigation that main refused, so its locators are not used after this: the page is read and clicked with `evaluate`.
 */
async function expectPageHolds(app: App) {
  const { page } = app
  const before = page.url()
  await withLocalPage(app, async (local, opened) => {
    await page.evaluate((to) => void (location.href = to), local)
    await expect.poll(opened).toEqual([local])
    expect(page.url()).toBe(before)
    for (const to of ['file:///C:/Windows/win.ini', 'javascript:document.title="moved"', 'data:text/html,moved']) {
      await page.evaluate((target) => void (location.href = target), to)
    }
    // A refused navigation is synchronous in main: a short settle shows nothing came after it.
    await page.waitForTimeout(500)
    expect(page.url()).toBe(before)
    expect(await opened()).toEqual([local])
    expect(await page.title()).not.toBe('moved')
  })
}

const pageText = (page: Page) => page.evaluate(() => document.querySelector('h1')?.textContent ?? '')
const pressTryAgain = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Try again')?.click())

test('T20.16 the couldn’t-start page stays put when it is told to go to another page; a web address goes to the browser, nothing else opens (AC 1, AC 2)', async () => {
  const { app, root } = await launchBroken()
  try {
    await expect(app.page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    await expectPageHolds(app)
    expect(await pageText(app.page)).toBe(CANT_START)
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.16 window.open from the helper page makes no window (AC 6, negative)', async () => {
  const { app, root } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    await withLocalPage(app, async (local, opened) => {
      await page.evaluate((to) => void window.open(to), local)
      await expect.poll(opened).toEqual([local])
    })
    await page.evaluate(() => void window.open('about:blank'))
    await page.waitForTimeout(500)
    expect(await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1)
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.16 Try again still leaves the page for the app once the cause is gone, with the guard in place (AC 3)', async () => {
  const { app, root, flag } = await launchBroken()
  try {
    const { page } = app
    await expect(page.getByRole('heading', { level: 1, name: CANT_START })).toBeVisible({ timeout: 20_000 })
    await expectPageHolds(app)
    rmSync(flag)
    await pressTryAgain(page)
    await expect(page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible({ timeout: 30_000 })
    expect(new URL(page.url()).origin).toBe(`http://127.0.0.1:${(await hello(app)).port}`)
  } finally {
    await stopAndClean(app, root)
  }
})

test('T20.16 the "keeps stopping" page holds too (AC 4)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    let pid = app.helperPid
    for (let death = 1; death <= 4; death++) {
      process.kill(pid)
      if (death === 4) break
      pid = await newHelperPid(app, pid)
    }
    await expect(app.page.getByRole('heading', { level: 1, name: KEEPS_STOPPING })).toBeVisible({ timeout: 20_000 })
    await expectPageHolds(app)
    expect(await pageText(app.page)).toBe(KEEPS_STOPPING)
  } finally {
    await app.stop()
  }
})
