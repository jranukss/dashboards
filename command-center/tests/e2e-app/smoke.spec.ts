import { expect, test } from '@playwright/test'
import { appUnderTest } from './app.ts'
import { QUIT_WAIT_MS } from './launch.ts'
import { isAlive } from './launchEnv.ts'

// T14.03. App-only specs (window, IPC, terminal, quit) build on this harness. Terminal specs assert the
// PTY output log (`app().ptyLog()`) or the xterm buffer with its scrollback, never the visible screen:
// ConPTY clears it when a command starts (CR14.01-03).

const app = appUnderTest()

test('T14.03 opens Home on the default fixture store', async () => {
  const main = app().page.getByRole('main')
  for (const name of ['Playground', 'Dashboards', 'Acme Portal']) {
    await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
  }
})

test('T14.03 the page has no Node globals', async () => {
  await expect(app().page.getByRole('main')).toBeVisible()
  const types = await app().page.evaluate(() => [typeof require, typeof process, typeof module])
  expect(types).toEqual(['undefined', 'undefined', 'undefined'])
})

test('T14.03 closing the window ends the app process; the helper keeps running (T20.01)', async () => {
  const electronExit = new Promise<void>((resolve) => app().electron.process().once('exit', () => resolve()))
  await app().page.close()
  // Electron's own teardown takes 1 to 13 s on a machine busy with other suites, so the bound is the one `quit()` gives the app (BUG-115): a hang, not a slow exit.
  const timedOut = Symbol('timed out')
  const first = await Promise.race([electronExit, new Promise((resolve) => setTimeout(() => resolve(timedOut), QUIT_WAIT_MS))])
  expect(first, `Electron exits within ${QUIT_WAIT_MS / 1000} s`).not.toBe(timedOut)
  expect(isAlive(app().helperPid), 'the helper outlives the app').toBe(true)
})
