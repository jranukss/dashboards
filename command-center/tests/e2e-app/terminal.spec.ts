import { readFileSync, renameSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { askHello, controlPath } from '../../server/host/control.ts'
import { tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { consoleHostsBelow, descendants } from './launchEnv.ts'

// T17.02: the terminal pane in the app window, on the stub `claude` in a real pseudo-terminal (T17.01). A session saved in the terminal
// view opens the pane. The pane is drawn by the WebGL renderer, so its text is not in the page: the tests read it by selecting a row
// (a drag) and copying (Ctrl+Shift+C) into the clipboard, which also tests the copy path, or read the bytes the stub received
// (`CC_STUB_INPUT_LOG`). ConPTY clears and moves the screen when a command starts, so no test relies on a row number.
test.setTimeout(120_000)

const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

const frame = (app: App) => app.page.getByRole('region', { name: 'Claude terminal' })
const textarea = (app: App) => frame(app).locator('.xterm-helper-textarea')
const status = (app: App) => frame(app).getByRole('status')

/** Creates a session saved in the terminal view and opens its page. `beforeOpen` runs with the session's folder before the page opens. */
async function openTerminalSession(app: App, title = 'Terminal session', beforeOpen?: (cwd: string) => void) {
  const { page } = app
  await expect(page.getByRole('main')).toBeVisible()
  const id = await page.evaluate(async (name) => {
    const res = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, title: name, view: 'terminal' }) })
    return ((await res.json()) as { sessionId: string }).sessionId
  }, title)
  if (beforeOpen) {
    const cwd = await page.evaluate(async (sessionId) => {
      const state = (await (await fetch('/api/state')).json()) as { store: { sessions: { id: string; cwd: string }[] } }
      return state.store.sessions.find((session) => session.id === sessionId)!.cwd
    }, id)
    beforeOpen(cwd)
  }
  await page.goto(`${new URL(page.url()).origin}/sessions/${id}`)
  await expect(frame(app)).toBeVisible()
  return id
}

/** The pane's geometry: the screen's box and one cell. xterm gives its textarea the size of a cell. */
const geometry = async (app: App) => {
  await app.page.locator('.xterm-screen').waitFor()
  return app.page.evaluate(() => {
    const box = document.querySelector('.xterm-screen')!.getBoundingClientRect()
    const cell = document.querySelector<HTMLTextAreaElement>('.xterm-helper-textarea')!
    return { x: box.x, y: box.y, width: box.width, height: box.height, cellWidth: parseFloat(cell.style.width), cellHeight: parseFloat(cell.style.height) }
  })
}

const clipboard = (app: App) => app.electron.evaluate(({ clipboard: board }) => board.readText())
/**
 * The clipboard after a copy. The page writes it asynchronously (`navigator.clipboard.writeText`), so a read right after the key or the click can come
 * first and see the old, empty clipboard (after the Copy selection click most single reads did on a quiet machine, T19.06 QA19.06-02), and a try then counted as a miss. This
 * waits up to 3 s for text; an empty answer after that means the copy had nothing to write.
 */
async function copied(app: App): Promise<string> {
  const deadline = Date.now() + 3000
  let text = await clipboard(app)
  while (!text && Date.now() < deadline) {
    await app.page.waitForTimeout(25)
    text = await clipboard(app)
  }
  return text
}
const setClipboard = (app: App, text: string) => app.electron.evaluate(({ clipboard: board }, value) => board.writeText(value), text)

/** Selects row `row` from its first cell to the end of the line by dragging (a triple click depends on how fast the clicks arrive). */
async function selectRow(app: App, row: number) {
  const g = await geometry(app)
  const y = g.y + (row + 0.5) * g.cellHeight
  await app.page.mouse.move(g.x + 1, y)
  await app.page.mouse.down()
  await app.page.mouse.move(g.x + g.width - 2, y, { steps: 4 })
  await app.page.mouse.up()
}

/**
 * The text of every row of the screen, one line per row: one drag from the first cell to the last and one Ctrl+Shift+C, so one try is a
 * single trip through the clipboard however many rows there are (walking the rows one by one cost seconds on a busy machine).
 */
async function screenText(app: App): Promise<string> {
  const g = await geometry(app)
  await app.electron.evaluate(({ clipboard: board }) => board.clear())
  await app.page.mouse.move(g.x + 1, g.y + 1)
  await app.page.mouse.down()
  await app.page.mouse.move(g.x + g.width - 2, g.y + g.height - 2, { steps: 4 })
  await app.page.mouse.up()
  await app.page.keyboard.press('Control+Shift+C')
  return copied(app)
}

const screenLines = async (app: App) => (await screenText(app)).split(/\r?\n/)

/** The row of the screen that holds `text`; undefined when none does. */
async function rowWith(app: App, text: string): Promise<number | undefined> {
  const found = (await screenLines(app)).findIndex((line) => line.includes(text))
  return found < 0 ? undefined : found
}

/**
 * The screen as a failure message shows it. A blank read can mean three things, so the report tells them apart: the screen is read twice, a
 * second apart, each with the length of the text the clipboard gave (0 means the selection or the clipboard was empty, not that the rows are
 * blank), and the PTY log says whether the output ever reached the app (the log holds `text` but the screen does not: the screen was cleared)
 * while the Copy selection button says whether xterm holds a selection.
 */
async function screenReport(app: App, text: string): Promise<string> {
  const read = async () => {
    const got = await screenText(app).catch((error: Error) => `(the screen could not be read: ${error.message})`)
    const rows = got.split(/\r?\n/).flatMap((line, row) => (line.trim() ? [`  row ${row}: ${line}`] : []))
    return `${rows.join('\n') || '  (every row is blank)'}\n  (the clipboard gave ${got.length} characters)`
  }
  const first = await read()
  await app.page.waitForTimeout(1000)
  const second = await read()
  const log = app.ptyLog()
  const button = await frame(app).getByRole('button', { name: /Copy selection/ }).getAttribute('aria-disabled', { timeout: 2000 }).catch(() => 'not found')
  return `${first}
The same read a second later:
${second}
The PTY log has ${log.length} characters and ${log.includes(text) ? 'holds' : 'does not hold'} "${text}"; Copy selection is aria-disabled=${button}.`
}

/** Waits until a row of the screen contains `text`; resolves to its row. A failure shows the rows the screen had. */
async function screenHas(app: App, text: string): Promise<number> {
  let found: number | undefined
  try {
    await expect.poll(async () => (found = await rowWith(app, text)), { timeout: 60_000, message: `the screen shows "${text}"` }).toBeDefined()
  } catch (error) {
    throw new Error(`${(error as Error).message}
The rows on screen at the end:
${await screenReport(app, text)}`)
  }
  return found!
}

/**
 * Tries `attempt(row)` until it returns `expected`. A miss is first tried again on the same row (a link or a selection takes a moment);
 * after 5 misses the row is looked up afresh, because a late repaint may have moved it. Resolves to the row that worked.
 * A failure names what was waited for, the row used, the last value the attempt gave and the rows on screen.
 */
async function retryOnRow<T>(app: App, text: string, firstRow: number, attempt: (row: number) => Promise<T>, expected: T, what: string): Promise<number> {
  let row = firstRow
  let misses = 0
  let last: T | undefined
  try {
    await expect
      .poll(async () => {
        last = await attempt(row)
        if (last !== expected && ++misses % 5 === 0) row = (await rowWith(app, text)) ?? row
        return last
      }, { timeout: 25_000, message: what })
      .toBe(expected)
    return row
  } catch (error) {
    throw new Error(`${what}: waited for ${JSON.stringify(expected)}, the last try gave ${JSON.stringify(last)} on row ${row} after ${misses} misses.
${(error as Error).message}
The rows on screen at the end:
${await screenReport(app, text)}`)
  }
}

/** Waits until the terminal has printed nothing for a second, so ConPTY's late repaints are over and the rows stay where they are. */
async function settled(app: App) {
  let last = -1
  await expect
    .poll(async () => {
      const length = app.ptyLog().length
      const quiet = length === last
      last = length
      await app.page.waitForTimeout(1000)
      return quiet
    }, { timeout: 60_000 })
    .toBe(true)
}

/**
 * Stops the app, and fails after STOP_GUARD_MS when the stop hangs, instead of using up the whole test timeout. `stop()` is made of stages that
 * each have their own bound (the look at the processes, the app's exit up to 20 s, the helper's exit up to 15 s, the folder's removal), and on a
 * machine under heavy load the stages together took up to 38 s with the app force-ended and 23 s for the look alone (T19.06, 20 runs of the
 * link and copy tests beside three suites and 14 busy loops). The guard was 30 s, so it failed tests whose body had passed; it now sits above
 * that. A slow stop is still shown: `stop-slow` (every stage's time) and `quit-forced` are annotations of the test and warnings in the log.
 */
const STOP_GUARD_MS = 60_000
async function stopApp(app: App) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`the app did not stop within ${STOP_GUARD_MS / 1000} s`)), STOP_GUARD_MS)))
  try {
    await Promise.race([app.stop(), hung])
  } finally {
    clearTimeout(timer)
  }
}

/** Types into the pane: a click puts focus in it. */
async function typeLine(app: App, text: string) {
  await textarea(app).focus()
  await app.page.keyboard.type(text)
  await app.page.keyboard.press('Enter')
}

/** Every chunk the stub read, as hex, one per element. */
const received = (file: string) => {
  try {
    return readFileSync(file, 'utf8').split('\n').filter(Boolean)
  } catch {
    return []
  }
}

test('T17.02 type and see output; resize; reopen keeps output and the process; exit and Start again (AC 1, 3, 4)', async () => {
  const folder = tempFolder('cc-term-args-')
  const argsLog = path.join(folder, 'args.jsonl')
  const app = await launchApp({ store: 'default', env: { CC_CLAUDE_ARGS_LOG: argsLog } })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await expect(status(app)).toBeHidden()
    await screenHas(app, 'Stub Claude Code')

    await typeLine(app, 'hello')
    await screenHas(app, 'echo: hello')

    // The window gets narrower: the screen follows it and the text stays whole.
    const wide = await geometry(app)
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 700))
    await expect.poll(async () => (await geometry(app)).width).toBeLessThan(wide.width)
    await screenHas(app, 'echo: hello')

    // The pane closes and opens again: the earlier output is there and the same process runs.
    const before = await descendants(app.helperPid)
    await page.goto(`${new URL(page.url()).origin}/`)
    await expect(frame(app)).toBeHidden()
    await page.goBack()
    await expect(frame(app)).toBeVisible()
    await screenHas(app, 'echo: hello')
    await screenHas(app, 'Stub Claude Code')
    expect(await descendants(app.helperPid)).toEqual(before)

    // The process ends: C-TERM-2 with Start again, which resumes the same conversation.
    await typeLine(app, '/exit')
    await expect(status(app)).toContainText('Claude Code exited. Start again continues this conversation.')
    await frame(app).getByRole('button', { name: 'Start again' }).click()
    // The button goes with the state: focus is in the terminal, not on the page (QA17.02-01).
    await expect(textarea(app)).toBeFocused()
    await expect(status(app)).toBeHidden()
    await screenHas(app, 'Stub Claude Code')
    const calls = readFileSync(argsLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { args: string[] })
    expect(calls).toHaveLength(2)
    expect(calls[1]!.args[0]).toBe('--resume')
    expect(calls[1]!.args[1]).toBe(calls[0]!.args[1])
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T17.02 the colours follow the theme without reopening (AC 2)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await page.emulateMedia({ colorScheme: 'light' })
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    const running = await descendants(app.helperPid)
    const background = () => page.locator('.xterm-scrollable-element').evaluate((el) => (el as HTMLElement).style.backgroundColor)
    // What the --term-bg token paints, asked of the browser.
    const token = () => page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.background = 'var(--term-bg)'
      document.querySelector('.cc-xterm')!.append(probe)
      const painted = getComputedStyle(probe).backgroundColor
      probe.remove()
      return painted
    })
    expect(await background()).toBe(await token())
    const light = await background()
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(background).not.toBe(light)
    expect(await background()).toBe(await token())
    expect(await background()).not.toBe('rgb(255, 255, 255)')
    // The same pane and process: nothing reopened.
    expect(await descendants(app.helperPid)).toEqual(running)
  } finally {
    await stopApp(app)
  }
})

test('T17.02 area keys and Escape: Ctrl+] and Ctrl+[ move focus and reach no process; Escape and Tab do; Shift and Alt variants are not taken (AC 5, 5a)', async () => {
  const folder = tempFolder('cc-term-keys-')
  const log = path.join(folder, 'input.log')
  const app = await launchApp({ store: 'default', env: { CC_STUB_INPUT_LOG: log } })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    const viewSwitch = page.getByRole('radio', { name: 'Terminal' })
    await textarea(app).focus()
    await page.keyboard.type('a')
    await expect.poll(() => received(log)).toContain('61')

    await page.keyboard.press('Control+BracketRight')
    await expect(viewSwitch).toBeFocused()
    await page.keyboard.press('Control+BracketLeft')
    await expect(textarea(app)).toBeFocused()
    await page.keyboard.press('Control+BracketLeft')
    await expect(viewSwitch).toBeFocused()
    await page.keyboard.press('Control+BracketRight')
    await expect(textarea(app)).toBeFocused()

    // Escape and Tab are Claude's; so is a Ctrl key that is not an area key.
    await page.keyboard.press('Escape')
    await expect.poll(() => received(log).join('')).toContain('1b')
    await expect.poll(() => app.ptyLog()).toContain('got Escape')
    await page.keyboard.press('Tab')
    await expect(textarea(app)).toBeFocused()
    await expect.poll(() => received(log).join('')).toContain('09')

    // Shift or Alt with a bracket is not an area key: focus stays in the terminal.
    await page.keyboard.press('Control+Shift+BracketRight')
    await page.keyboard.press('Control+Alt+BracketLeft')
    await expect(textarea(app)).toBeFocused()

    // Neither area key reached the stub: no 0x1D, and no 0x1B other than the one Escape sent.
    const bytes = received(log).join('')
    expect(bytes).not.toContain('1d')
    expect(bytes.split('1b')).toHaveLength(2)
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T17.02 a dialog over the terminal view keeps Ctrl+] from moving focus (AC 11)', async () => {
  const folder = tempFolder('cc-term-dialog-')
  const log = path.join(folder, 'input.log')
  const app = await launchApp({ store: 'default', env: { CC_STUB_INPUT_LOG: log } })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    // Inside the terminal Ctrl+K goes to Claude Code, so the command bar opens from the View switch.
    await page.getByRole('radio', { name: 'Terminal' }).focus()
    await page.keyboard.press('Control+k')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const focused = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))
    await page.keyboard.press('Control+BracketRight')
    expect(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))).toBe(focused)
    await expect(textarea(app)).not.toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    expect(received(log)).toEqual([])
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T17.02 a web address in the output opens in the default browser (AC 6)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    // The app's own `shell.openExternal` is replaced in the main process by a log: nothing opens on the machine.
    await app.electron.evaluate(({ shell }) => {
      const opened: string[] = []
      ;(globalThis as { __opened?: string[] }).__opened = opened
      shell.openExternal = async (url: string) => void opened.push(url)
    })
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await typeLine(app, 'link')
    await screenHas(app, 'https://example.com/stub-link')
    await settled(app)
    const row = await screenHas(app, 'https://example.com/stub-link')
    const g = await geometry(app)
    // The address starts at column 4 of its row: hovering inside it makes xterm show its link cursor, and a click there opens it.
    // xterm finds the link a moment after the pointer arrives: the pointer move is tried again, and the row is looked up afresh after a few misses.
    const point = { x: g.x + g.cellWidth * 10, y: g.y + (row + 0.5) * g.cellHeight }
    const linkRow = await retryOnRow(app, 'https://example.com/stub-link', row, async (current) => {
      const y = g.y + (current + 0.5) * g.cellHeight
      // xterm asks for the links of a row once and keeps the answer while the pointer stays on that row: an answer given before the
      // output was complete stays empty. Visiting another row first makes xterm ask again.
      await page.mouse.move(point.x, y + (current === 0 ? 1 : -1) * g.cellHeight)
      await page.mouse.move(point.x - 20, y)
      await page.mouse.move(point.x, y)
      await page.waitForTimeout(200)
      return page.locator('.xterm-screen.xterm-cursor-pointer').count()
    }, 1, 'the pointer over the web address shows the link cursor')
    await page.mouse.click(point.x, g.y + (linkRow + 0.5) * g.cellHeight)
    await expect
      .poll(() => app.electron.evaluate(() => (globalThis as { __opened?: string[] }).__opened), { message: 'the click on the web address handed it to the default browser (the opener got these addresses)' })
      .toEqual(['https://example.com/stub-link'])
    // The page itself did not navigate.
    await expect(frame(app)).toBeVisible()
  } finally {
    await stopApp(app)
  }
})

test('T17.02 copy and paste: Ctrl+Shift+C and the Copy selection button copy, Ctrl+Shift+V pastes into Claude (AC 7)', async () => {
  const folder = tempFolder('cc-term-paste-')
  const inputLog = path.join(folder, 'input.log')
  const app = await launchApp({ store: 'default', env: { CC_STUB_INPUT_LOG: inputLog } })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await typeLine(app, 'hello')
    await expect.poll(() => app.ptyLog()).toContain('echo: hello')

    const copyButton = frame(app).getByRole('button', { name: /Copy selection/ })
    // The button waits for a selection.
    await expect(copyButton).toHaveAttribute('aria-disabled', 'true')
    await settled(app)
    const row = await screenHas(app, 'echo: hello')
    // The selection and the copy are tried again, and the row is looked up afresh after a few misses.
    await retryOnRow(app, 'echo: hello', row, async (current) => {
      await selectRow(app, current)
      await app.electron.evaluate(({ clipboard: board }) => board.clear())
      await copyButton.click()
      return copied(app)
    }, 'echo: hello', 'Copy selection copies the row')

    // Paste: the text lands in Claude's input, and Enter sends it.
    // The clipboard belongs to the whole machine: another app's copy (a suite running beside this one) replaces what was set here (T19.06).
    // So the words are set just before each press, not once for the whole wait.
    // The browser pastes a moment after the key, and under load the key can be lost: the paste is tried again only while the stub has nothing,
    // and Enter waits until it has the text, or it could go first and leave the text unsent.
    const pasted = () => received(inputLog).join('').includes(Buffer.from('pasted words').toString('hex'))
    let presses = 0
    try {
      await expect
        .poll(async () => {
          if (!pasted()) {
            presses++
            await textarea(app).focus()
            await setClipboard(app, 'pasted words')
            await page.keyboard.press('Control+Shift+V')
            await page.waitForTimeout(1500)
          }
          return pasted()
        }, { timeout: 25_000, message: 'the stub received the pasted words' })
        .toBe(true)
    } catch (error) {
      throw new Error(`${(error as Error).message}
Ctrl+Shift+V was pressed ${presses} times with "${await clipboard(app)}" in the clipboard (expected "pasted words"); the stub received ${JSON.stringify(Buffer.from(received(inputLog).join(''), 'hex').toString('latin1'))}.`)
    }
    await page.keyboard.press('Enter')
    await screenHas(app, 'echo: pasted words')
  } finally {
    await stopApp(app)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('T17.02 after the process exits, Tab and Shift+Tab reach Start again with real key presses, and Enter and Space start it again (QA17.02-02)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    const start = frame(app).getByRole('button', { name: 'Start again' })
    const copy = frame(app).getByRole('button', { name: /Copy selection/ })
    for (const [round, key] of ['Enter', 'Space'].entries()) {
      await typeLine(app, '/exit')
      await expect(status(app)).toContainText('Claude Code exited.')
      // From the terminal, one Tab; from the header (after Ctrl+]) a few; never stuck in the terminal.
      await page.keyboard.press('Tab')
      await expect(start).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(textarea(app)).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(copy).toBeFocused()
      await page.keyboard.press('Control+BracketRight')
      await page.keyboard.press('Control+BracketLeft')
      await expect(textarea(app)).toBeFocused()
      await page.keyboard.press('Control+BracketRight')
      await expect(page.getByRole('radio', { name: 'Terminal' })).toBeFocused()
      let presses = 0
      while (!(await start.evaluate((el) => el === document.activeElement)) && presses++ < 8) await page.keyboard.press('Tab')
      expect(presses, 'Start again is a few Tab presses from the header').toBeLessThan(8)
      await page.keyboard.press(key)
      await expect(status(app)).toBeHidden()
      await expect(textarea(app)).toBeFocused()
      await expect.poll(() => (app.ptyLog().match(/Stub Claude Code/g) ?? []).length).toBeGreaterThan(round + 1)
    }
  } finally {
    await stopApp(app)
  }
})

test('T17.02 when the terminal cannot start, Tab and Shift+Tab reach Try again with real key presses, and Enter and Space try again (QA17.02-02)', async () => {
  const app = await launchApp({ store: 'default' })
  let moved: { from: string; to: string } | undefined
  try {
    const { page } = app
    // The session's folder is moved away, so the helper refuses to start Claude there.
    await openTerminalSession(app, 'Terminal session', (cwd) => {
      moved = { from: cwd, to: `${cwd} moved` }
      renameSync(moved.from, moved.to)
    })
    const alert = frame(app).getByRole('alert')
    await expect(alert).toBeVisible({ timeout: 30_000 })
    const retry = frame(app).getByRole('button', { name: 'Try again' })
    const copy = frame(app).getByRole('button', { name: /Copy selection/ })
    await textarea(app).focus()
    await page.keyboard.press('Tab')
    await expect(retry).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(textarea(app)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(copy).toBeFocused()
    await page.keyboard.press('Control+BracketRight')
    await page.keyboard.press('Control+BracketLeft')
    await expect(textarea(app)).toBeFocused()
    // Trying again while the folder is still gone fails the same way, and focus is back in the terminal, not on the page.
    await page.keyboard.press('Tab')
    await expect(retry).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(textarea(app)).toBeFocused()
    await expect(alert).toBeVisible()
    // The folder is back: Space on Try again starts Claude.
    renameSync(moved!.to, moved!.from)
    await page.keyboard.press('Tab')
    await expect(retry).toBeFocused()
    await page.keyboard.press('Space')
    await expect(alert).toBeHidden({ timeout: 30_000 })
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await expect(textarea(app)).toBeFocused()
  } finally {
    if (moved) {
      try {
        renameSync(moved.to, moved.from)
      } catch {
        // Already back.
      }
    }
    await stopApp(app)
  }
})

test('T17.02 the helper dies: the pane says reconnecting, then the terminal is back (AC 8)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    const old = app.helperPid
    process.kill(old)
    await expect(status(app)).toContainText('Reconnecting to Claude…', { timeout: 15_000 })
    // The supervisor starts a new helper and the window loads the same page from it.
    await expect.poll(async () => (await askHello(controlPath(app.dataDir, app.env), 1000).catch(() => undefined))?.pid, { timeout: 30_000 }).not.toBe(old)
    await expect(status(app)).toBeHidden({ timeout: 30_000 })
    await screenHas(app, 'Stub Claude Code')
    expect(page.url()).toContain('/sessions/')
  } finally {
    await stopApp(app)
  }
})

test('T17.02 the frame has no axe violations, light and dark, and the bar and description read the Windows way (AC 10)', async () => {
  test.skip(process.platform === 'darwin', 'the macOS wording is checked in the component tests with an injected platform')
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await expect(frame(app).locator('.cc-term__leave')).toHaveText('Ctrl+] or Ctrl+[ moves focus out of the terminal')
    const group = frame(app).getByRole('group', { name: 'Terminal input and output' })
    await expect(group).toHaveAccessibleDescription('Press Control plus right bracket or Control plus left bracket to leave.')
    // Axe's own runner opens a second page, which the app's window cannot, so the library runs inside the page.
    await page.evaluate(AXE_SOURCE)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(scheme)
      const violations = await page.evaluate(async () => {
        const axe = (window as unknown as { axe: { run(context: string, options: object): Promise<{ violations: { id: string }[] }> } }).axe
        return (await axe.run('.cc-term', { rules: { 'target-size': { enabled: true } } })).violations.map((violation) => violation.id)
      })
      expect(violations, scheme).toEqual([])
    }
  } finally {
    await stopApp(app)
  }
})

test('T17.02 at 360 px the page never scrolls sideways; the terminal scrolls inside its frame (AC 10)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const { page } = app
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(360, 760))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(360)
    const sizes = await page.evaluate(() => {
      const screenBox = document.querySelector('.cc-term__screen')!
      return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, inner: screenBox.scrollWidth - screenBox.clientWidth }
    })
    expect(sizes.page).toBeLessThanOrEqual(0)
    expect(sizes.inner).toBeGreaterThan(0)
  } finally {
    await stopApp(app)
  }
})

test('T17.08 exit leaves no process (AC 2)', async () => {
  test.skip(process.platform !== 'win32', 'ConPTY starts a conhost.exe per terminal; macOS and Linux have none')
  const app = await launchApp({ store: 'default' })
  try {
    await openTerminalSession(app)
    await expect.poll(() => app.ptyLog()).toContain('Stub Claude Code')
    await expect.poll(() => consoleHostsBelow(app.helperPid), { message: 'the running terminal has its console host' }).toHaveLength(1)
    await typeLine(app, '/exit')
    await expect(status(app)).toContainText('Claude Code exited. Start again continues this conversation.')
    await expect.poll(() => consoleHostsBelow(app.helperPid), { timeout: 10_000, intervals: [500] }).toEqual([])
  } finally {
    await stopApp(app)
  }
})
