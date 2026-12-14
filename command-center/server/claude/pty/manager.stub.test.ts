import childProcess from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeSandbox, STUB_CLAUDE, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../../host/paths.ts'
import { isAlive } from '../../host/processes.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createPtyManager } from './manager.ts'
import type { PtyManager } from './manager.ts'

// The real node-pty (plain Node) running the stub `claude` in its interactive mode: what the app's terminal does, without Electron.
const SESSION = '5d3c6a52-2a4b-4f43-9e0e-0a1f1c7c7e01'
let root = ''
let store: Store
let argsLog = ''

// On Windows node-pty's kill forks a helper that lists the console's processes; once the shell has ended it fails with
// "AttachConsole failed" and its stack trace (Module.load ...) lands in the test output. The helper's stderr is
// captured here and the expected error asserted, so nothing stray is printed.
const consoleListAgents: { child: ChildProcess; stderr: string[] }[] = []
beforeAll(() => {
  const fork = childProcess.fork
  vi.spyOn(childProcess, 'fork').mockImplementation(((...args: Parameters<typeof fork>) => {
    const [modulePath, argv, options] = args
    const child = fork(modulePath, Array.isArray(argv) ? argv : [], { ...(Array.isArray(argv) ? options : argv), silent: true })
    const stderr: string[] = []
    child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()))
    consoleListAgents.push({ child, stderr })
    return child
  }) as typeof fork)
})
afterAll(async () => {
  await Promise.all(consoleListAgents.map(({ child }) => (child.exitCode === null && child.signalCode === null ? new Promise((resolve) => child.once('exit', resolve)) : undefined)))
  vi.restoreAllMocks()
  for (const { stderr } of consoleListAgents) {
    const text = stderr.join('')
    if (text) expect(text).toContain('AttachConsole failed')
  }
}, 15_000)

beforeEach(async () => {
  root = tempFolder('cc-pty-real-')
  mkdirSync(path.join(root, 'home'))
  mkdirSync(path.join(root, 'project'))
  argsLog = path.join(root, 'args.jsonl')
  const session = { id: 'a', claudeSessionId: SESSION, owner: { kind: 'general' }, cwd: path.join(root, 'project'), title: 'Terminal', view: 'chat', permissionMode: 'acceptEdits', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 }
  store = await openStore({ load: async () => ({ ...emptyStore(), sessions: [session] }), save: async () => {}, watch: () => () => {} } as never)
})
afterEach(async () => {
  // A test that failed leaves its terminal running: it is closed before its folder is removed.
  await Promise.all(started.splice(0).map((manager) => manager.closeAll()))
  await store.close()
  removeSandbox(root)
})

const started: PtyManager[] = []
function terminals() {
  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: path.join(root, 'home'), CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_ARGS_LOG: argsLog })
  const manager = createPtyManager({ store, lock: createSessionLock(), owned: createOwned({ store, host }), host, dataDir: path.join(root, 'data') })
  started.push(manager)
  return manager
}

/** Every transcript line of the session, parsed. */
function transcript(): { type: string; message?: { content: unknown } }[] {
  const projects = path.join(root, 'home', 'projects')
  const dir = readdirSync(projects)[0]
  return readFileSync(path.join(projects, dir!, `${SESSION}.jsonl`), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
}

describe('terminal manager with the stub claude in a real pseudo-terminal', () => {
  it('T17.01 the banner arrives, the typed line is echoed and reaches the transcript, close leaves no process (AC 1, AC 3, AC 7)', async () => {
    const manager = terminals()
    expect(await manager.open('a', 100, 30)).toEqual({ ok: true })
    const pid = store.get().sessions[0]!.pid!
    expect(isAlive(pid)).toBe(true)
    const args = JSON.parse(readFileSync(argsLog, 'utf8').trim())
    expect(args.args).toEqual(['--session-id', SESSION, '--permission-mode', 'acceptEdits'])
    expect(path.resolve(args.cwd)).toBe(path.join(root, 'project'))

    let output = ''
    manager.attach('a', (data) => (output += data))!
    await waitFor(() => manager.attach('a', () => {})!.buffer.includes('> '))
    expect(manager.attach('a', () => {})!.buffer).toContain(`session ${SESSION}`)
    manager.write('a', 'hello\r')
    await waitFor(() => output.includes('echo: hello'))
    expect(transcript().map((line) => line.type)).toEqual(['user', 'assistant'])

    await manager.close('a')
    expect(manager.isOpen('a')).toBe(false)
    await waitFor(() => !isAlive(pid))
    expect(store.get().sessions[0]!.pid).toBeUndefined()
  }, 30_000)

  it('T17.01 output printed while no one is attached is replayed to the next client, then live data follows (AC 4)', async () => {
    const manager = terminals()
    await manager.open('a', 100, 30)
    manager.write('a', 'count 3\r')
    // Nobody is attached while the numbers print.
    await waitFor(() => /\r\n3\r\n/.test(manager.attach('a', () => {})!.buffer))
    const live: string[] = []
    const attached = manager.attach('a', (data) => live.push(data))!
    expect(attached.buffer).toMatch(/1\r\n2\r\n3\r\n/)
    manager.write('a', 'again\r')
    await waitFor(() => live.join('').includes('echo: again'))
    await manager.close('a')
  }, 30_000)

  it('T17.01 a session with a transcript is resumed; /exit ends the terminal and frees the lock', async () => {
    const manager = terminals()
    await manager.open('a', 100, 30)
    manager.write('a', 'first\r')
    await waitFor(() => manager.attach('a', () => {})!.buffer.includes('echo: first'))
    const exited = new Promise<number>((resolve) => manager.onExit('a', resolve))
    manager.write('a', '/exit\r')
    expect(await exited).toBe(0)
    expect(manager.isOpen('a')).toBe(false)

    expect(await manager.open('a', 100, 30)).toEqual({ ok: true })
    const calls = readFileSync(argsLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    expect(calls[1].args.slice(0, 2)).toEqual(['--resume', SESSION])
    manager.write('a', 'second\r')
    await waitFor(() => manager.attach('a', () => {})!.buffer.includes('echo: second'))
    expect(transcript().filter((line) => line.type === 'user').map((line) => line.message?.content)).toEqual(['first', 'second'])
    await manager.close('a')
  }, 30_000)
})

async function waitFor(done: () => boolean, ms = 15_000) {
  const deadline = Date.now() + ms
  while (!done()) {
    if (Date.now() > deadline) throw new Error('timed out waiting')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}
