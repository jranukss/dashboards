import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { connectTerminal } from '../../src/data/terminal.ts'
import type { TerminalConnection, TerminalEnd } from '../../src/data/terminal.ts'
import { tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { switchToTerminal } from './view.ts'
import { hasPrompt } from './prompt.ts'
import { descendants, isAlive } from './launchEnv.ts'

// T17.01: the terminal in the background helper, on the stub `claude` in a real pseudo-terminal (Electron-as-Node, node-pty).
// The client is src/data/terminal.ts from Node: it sends no Origin, so the helper's token travels in the header. `s-play-1`
// has a fixture transcript, so it is resumed. ConPTY clears the screen: the tests read the output, never a screen.
const SESSION = 's-play-1'
const CLAUDE_SESSION = '7b1d2f64-3c0a-4e8b-9a51-2d6f0c4e8a11'

/** A connection that collects its output and remembers how it ended. */
function watch(app: App, sessionId = SESSION) {
  const terminal: TerminalConnection = connectTerminal(sessionId, { baseUrl: `ws://127.0.0.1:${app.helperPort}`, token: app.helperToken })
  const state = { text: '', end: undefined as TerminalEnd | undefined }
  terminal.onData((data) => (state.text += data))
  terminal.onExit((end) => (state.end = end))
  return { terminal, state }
}

/** Resolves once `read()` is true. */
async function until(read: () => boolean, what: string, ms = 20_000) {
  const deadline = Date.now() + ms
  while (!read()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/** The user lines of the session's transcript in the test's Claude home. */
function userLines(app: App): string[] {
  const projects = path.join(app.env.CC_CLAUDE_HOME!, 'projects')
  const file = readdirSync(projects).map((dir) => path.join(projects, dir, `${CLAUDE_SESSION}.jsonl`)).find((candidate) => existsSync(candidate))!
  return readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((entry) => entry.type === 'user').map((entry) => entry.message.content)
}

test('T17.01 open runs the stub in a terminal in the session folder, input is echoed into the transcript, and stopping the helper leaves no process (AC 1, 2, 3, 7)', async () => {
  const argsFolder = tempFolder('cc-pty-args-')
  const argsLog = path.join(argsFolder, 'args.jsonl')
  const app = await launchApp({ store: 'default', env: { CC_CLAUDE_ARGS_LOG: argsLog } })
  try {
    await switchToTerminal(app, SESSION)
    const { terminal, state } = watch(app)
    terminal.open(100, 30)
    await until(() => state.text.includes('Stub Claude Code'), 'the banner')
    const call = JSON.parse(readFileSync(argsLog, 'utf8').trim())
    expect(call.args).toEqual(['--resume', CLAUDE_SESSION, '--permission-mode', 'acceptEdits', '--model', 'sonnet'])
    expect(path.basename(call.cwd)).toBe('Fixture Playground Project')

    terminal.send('hello\r')
    await until(() => state.text.includes('echo: hello'), 'the echo')
    expect(userLines(app).at(-1)).toBe('hello')
    expect(app.ptyLog()).toContain('echo: hello')
    expect(await descendants(app.helperPid)).not.toHaveLength(0)
    terminal.close()
  } finally {
    // `stop` fails when the helper or anything below it (the terminal's claude) is still there once it has had time to exit (launch.ts).
    await app.stop()
    rmSync(argsFolder, { recursive: true, force: true })
  }
})

test('T17.01 a second open while the terminal runs starts nothing new; /exit ends the terminal and tells the client its exit code', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    await switchToTerminal(app, SESSION)
    const { terminal, state } = watch(app)
    terminal.open()
    await until(() => hasPrompt(state.text), 'the prompt')
    const before = await descendants(app.helperPid)
    terminal.open()
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(await descendants(app.helperPid)).toEqual(before)
    terminal.send('/exit\r')
    await until(() => state.end !== undefined, 'the exit')
    expect(state.end).toEqual({ kind: 'exit', code: 0 })
  } finally {
    await app.stop()
  }
})

test('T17.01 quit the app with a terminal running: it keeps running in the helper, and a new connection replays what it printed meanwhile (AC 4, 7)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    await switchToTerminal(app, SESSION)
    const first = watch(app)
    first.terminal.open(100, 30)
    await until(() => hasPrompt(first.state.text), 'the prompt')
    first.terminal.send('count 60\r')
    await until(() => /\r\n2\r\n/.test(first.state.text), 'the first numbers')
    first.terminal.close()

    await app.quit()
    expect(isAlive(app.helperPid), 'the helper outlives the app').toBe(true)
    const running = await descendants(app.helperPid)
    expect(running, 'the terminal outlives the app').not.toHaveLength(0)
    await new Promise((resolve) => setTimeout(resolve, 4000))

    const second = watch(app)
    await until(() => /\r\n1\r\n2\r\n3\r\n4\r\n5\r\n/.test(second.state.text), 'the replayed numbers')
    const seen = Math.max(...[...second.state.text.matchAll(/\r\n(\d+)\r\n/g)].map((m) => Number(m[1])))
    expect(seen, 'the numbers printed while the app was closed').toBeGreaterThanOrEqual(5)
    await until(() => Math.max(...[...second.state.text.matchAll(/\r\n(\d+)\r\n/g)].map((m) => Number(m[1]))) > seen, 'live numbers after the replay')
    second.terminal.close()
  } finally {
    await app.stop()
  }
})

test('T17.01 a client with no token, or a token only in the URL, cannot open a terminal, and an unknown session starts nothing (AC 6, 6a)', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const refused = (url: string, options?: { headers: Record<string, string> }) =>
      new Promise<boolean>((resolve) => {
        const socket = new WebSocket(url, options as unknown as string[])
        socket.onopen = () => (socket.close(), resolve(false))
        socket.onerror = () => resolve(true)
      })
    const base = `ws://127.0.0.1:${app.helperPort}/api/terminal/${SESSION}`
    expect(await refused(base), 'no token').toBe(true)
    expect(await refused(`${base}?token=${app.helperToken}`), 'token in the URL').toBe(true)
    expect(await refused(`ws://127.0.0.1:${app.helperPort}/api/terminal/no-such-session`, { headers: { 'x-cc-host-token': app.helperToken } }), 'unknown session').toBe(true)
    expect(await descendants(app.helperPid), 'nothing started').toHaveLength(0)
  } finally {
    await app.stop()
  }
})
