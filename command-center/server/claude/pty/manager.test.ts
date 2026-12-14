import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Project } from '../../../shared/model.ts'
import { hostEnv } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import type { ChildInfo } from '../../host/processes.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createPtyManager, CLOSE_GRACE_MS } from './manager.ts'
import type { PtyOptions, PtyProcess } from './manager.ts'
import { RING_BYTES } from './ring.ts'

let home = ''
let folder = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-pty-home-'))
  folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-pty-cwd-')))
})
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(stores.splice(0).map((s) => s.close()))
  rmSync(home, { recursive: true, force: true })
  rmSync(folder, { recursive: true, force: true })
})

const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  accountId: 'system',
  owner: { kind: 'project', projectId: 'p1' },
  cwd: folder,
  title: 'Chat',
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

/** A pseudo-terminal that records what it is given; tests make it print and exit. */
class FakePty implements PtyProcess {
  static nextPid = 1000
  readonly pid = FakePty.nextPid++
  readonly file: string
  readonly args: string[]
  readonly options: PtyOptions
  readonly written: string[] = []
  readonly resized: [number, number][] = []
  killed = false
  kills = 0
  /** Makes `kill` throw, as node-pty does on a pty it already released. */
  killThrows = false
  private dataListeners: ((data: string) => void)[] = []
  private exitListeners: ((event: { exitCode: number }) => void)[] = []
  /** Ends the terminal when this text is written to it. */
  exitOn: string | undefined
  constructor(file: string, args: string[], options: PtyOptions) {
    this.file = file
    this.args = args
    this.options = options
  }
  onData(listener: (data: string) => void) {
    this.dataListeners.push(listener)
  }
  onExit(listener: (event: { exitCode: number }) => void) {
    this.exitListeners.push(listener)
  }
  write(data: string) {
    this.written.push(data)
    if (this.exitOn !== undefined && data === this.exitOn) this.exit(0)
  }
  resize(cols: number, rows: number) {
    this.resized.push([cols, rows])
  }
  kill() {
    this.killed = true
    this.kills++
    if (this.killThrows) throw new Error('already released')
  }
  print(data: string) {
    for (const listener of this.dataListeners) listener(data)
  }
  exit(exitCode: number) {
    for (const listener of this.exitListeners) listener({ exitCode })
  }
}

async function harness(sessions: ClaudeSession[] = [session()], extra: { log?: (m: string) => void; env?: NodeJS.ProcessEnv; found?: boolean; platform?: NodeJS.Platform; beforeLaunch?: (accountId: string) => Promise<void> } = {}) {
  const project = { id: 'p1', name: 'Playground', folder } as Project
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), projects: [project], sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home, ...extra.env }, extra.platform)
  const lock = createSessionLock()
  const owned = createOwned({ store, host, startTime: async () => 1 })
  const spawned: FakePty[] = []
  const spawnedAt: number[] = []
  /** The `conhost.exe` children the fake listing returns; a test fills it. */
  const consoleHosts: ChildInfo[] = []
  const listChildren = vi.fn(async (_parent: number, _name: string, _host: HostEnv) => [...consoleHosts])
  const killPid = vi.fn()
  const killTree = vi.fn(async () => true)
  const started: string[] = []
  const ended: [string, number][] = []
  const manager = createPtyManager({
    store,
    lock,
    owned,
    host,
    dataDir: path.join(home, 'data'),
    log: extra.log,
    beforeLaunch: extra.beforeLaunch,
    spawnPty: async () => (file, args, options) => {
      const pty = new FakePty(file, args, options)
      spawned.push(pty)
      spawnedAt.push(Date.now())
      return pty
    },
    locate: () => (extra.found === false ? { path: '', found: false } : { path: '/fake/claude', found: true }),
    killTree,
    childrenNamed: listChildren,
    killPid,
    onStarted: (id) => started.push(id),
    onEnded: (id, code) => ended.push([id, code]),
  })
  const record = (id = 'a') => store.get().sessions.find((s) => s.id === id)!
  return { store, manager, lock, owned, spawned, spawnedAt, consoleHosts, listChildren, killPid, killTree, record, started, ended }
}

describe('terminal session manager', () => {
  it('T17.01 a new session starts claude with --session-id, the permission mode and the model, in the session folder', async () => {
    const h = await harness([session({ permissionMode: 'acceptEdits', model: 'claude-opus-4-5' })])
    expect(await h.manager.open('a', 100, 30)).toEqual({ ok: true })
    const [pty] = h.spawned
    expect(pty!.file).toBe('/fake/claude')
    expect(pty!.args).toEqual(['--session-id', 'claude-a', '--permission-mode', 'acceptEdits', '--model', 'claude-opus-4-5'])
    expect(pty!.options).toMatchObject({ name: 'xterm-256color', cols: 100, rows: 30, cwd: folder })
    expect(pty!.options.env.TERM).toBe('xterm-256color')
    expect(h.manager.isOpen('a')).toBe(true)
    expect(h.lock.holder('claude-a')).toBe('terminal')
  })

  it("T15.13 an archived project's session never starts a terminal; unarchived it does (BUG-093 AC 4, 5)", async () => {
    const h = await harness([session(), session({ id: 'g', owner: { kind: 'general' } })])
    h.store.apply((d) => void (d.projects[0]!.closedAt = 5))
    expect(await h.manager.open('a', 80, 24)).toEqual({ ok: false, status: 409, error: 'This project is archived. Unarchive it to continue.' })
    expect(h.spawned).toHaveLength(0)
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(await h.manager.open('g', 80, 24)).toEqual({ ok: true })
    h.store.apply((d) => void delete d.projects[0]!.closedAt)
    expect(await h.manager.open('a', 80, 24)).toEqual({ ok: true })
  })

  it('T17.01 no --model when the session has none', async () => {
    const h = await harness()
    await h.manager.open('a', 80, 24)
    expect(h.spawned[0]!.args).toEqual(['--session-id', 'claude-a', '--permission-mode', 'default'])
  })

  it('T17.04 a read-only session (a general conversation) runs with the read-only tools only', async () => {
    const h = await harness([session({ readOnly: true })])
    await h.manager.open('a', 80, 24)
    const tools = 'Read,Glob,Grep,WebSearch,WebFetch,AskUserQuestion'
    expect(h.spawned[0]!.args).toEqual(['--session-id', 'claude-a', '--permission-mode', 'default', '--tools', tools, '--allowedTools', tools])
  })

  it('T17.01 a session with a transcript is resumed with --resume', async () => {
    const dir = path.join(home, 'projects', 'some-project')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'claude-a.jsonl'), '')
    const h = await harness()
    await h.manager.open('a', 80, 24)
    expect(h.spawned[0]!.args.slice(0, 2)).toEqual(['--resume', 'claude-a'])
    expect(h.spawned[0]!.args).not.toContain('--session-id')
  })

  it('T17.01 the environment is the chat one: no Claude Code markers, no API key; TERM is set', async () => {
    const h = await harness([session()], { env: { CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'cli', ANTHROPIC_API_KEY: 'sk-secret', ANTHROPIC_AUTH_TOKEN: 'tok', PATH_MARKER: 'kept' } })
    await h.manager.open('a', 80, 24)
    const env = h.spawned[0]!.options.env
    expect(env).not.toHaveProperty('CLAUDECODE')
    expect(env).not.toHaveProperty('CLAUDE_CODE_ENTRYPOINT')
    expect(env).not.toHaveProperty('ANTHROPIC_API_KEY')
    expect(env).not.toHaveProperty('ANTHROPIC_AUTH_TOKEN')
    expect(env.PATH_MARKER).toBe('kept')
    expect(env.TERM).toBe('xterm-256color')
  })

  it('T17.03 the terminal gets CC_APP_SESSION with the app session id, and the callbacks hear it start and end', async () => {
    const h = await harness([session({ id: 'app-1' })], { env: { CC_APP_SESSION: 'inherited' } })
    await h.manager.open('app-1', 80, 24)
    expect(h.spawned[0]!.options.env.CC_APP_SESSION).toBe('app-1')
    expect(h.started).toEqual(['app-1'])
    h.spawned[0]!.exit(3)
    expect(h.ended).toEqual([['app-1', 3]])
  })

  it('T17.03 follow moves the session and its lock to the new Claude id; a taken id or a closed terminal refuses', async () => {
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })])
    expect(h.manager.follow('a', 'claude-new')).toBe(false)
    await h.manager.open('a', 80, 24)
    expect(h.manager.follow('a', 'claude-a')).toBe(false)
    h.lock.acquire('claude-b', 'chat')
    expect(h.manager.follow('a', 'claude-b')).toBe(false)
    h.lock.release('claude-b', 'chat')
    expect(h.manager.follow('a', 'claude-b'), 'an idle record of another session holds the id').toBe(false)
    expect(h.manager.follow('a', 'claude-new')).toBe(true)
    expect(h.record().claudeSessionId).toBe('claude-new')
    expect(h.lock.holder('claude-new')).toBe('terminal')
    expect(h.lock.holder('claude-a')).toBeUndefined()
    h.spawned[0]!.exit(0)
    expect(h.lock.holder('claude-new')).toBeUndefined()
  })

  it('T17.01 the pid is recorded on the session while the terminal runs and cleared when it ends', async () => {
    const h = await harness()
    await h.manager.open('a', 80, 24)
    expect(h.record().pid).toBe(h.spawned[0]!.pid)
    h.spawned[0]!.exit(0)
    expect(h.record().pid).toBeUndefined()
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.lock.holder('claude-a')).toBeUndefined()
  })

  it('T17.01 opening a running terminal starts nothing new and resizes it', async () => {
    const h = await harness()
    await Promise.all([h.manager.open('a', 80, 24), h.manager.open('a', 80, 24)])
    expect(await h.manager.open('a', 120, 40)).toEqual({ ok: true })
    expect(h.spawned).toHaveLength(1)
    expect(h.spawned[0]!.resized).toEqual([[120, 40]])
  })

  it('T17.01 write and resize reach the terminal; neither works when none runs', async () => {
    const h = await harness()
    expect(h.manager.write('a', 'x')).toBe(false)
    expect(h.manager.resize('a', 10, 10)).toBe(false)
    await h.manager.open('a', 80, 24)
    expect(h.manager.write('a', 'hello\r')).toBe(true)
    expect(h.manager.resize('a', 90, 30)).toBe(true)
    expect(h.spawned[0]!.written).toEqual(['hello\r'])
    expect(h.spawned[0]!.resized).toEqual([[90, 30]])
  })

  it('T17.01 output printed with no one attached is given first, then live data (AC 4)', async () => {
    const h = await harness()
    await h.manager.open('a', 80, 24)
    const pty = h.spawned[0]!
    pty.print('banner\r\n')
    pty.print('1\r\n')
    const live: string[] = []
    const attached = h.manager.attach('a', (data) => live.push(data))!
    expect(attached.buffer).toBe('banner\r\n1\r\n')
    pty.print('2\r\n')
    expect(live).toEqual(['2\r\n'])
    attached.detach()
    pty.print('3\r\n')
    expect(live).toEqual(['2\r\n'])
    // A second pane gets everything again.
    expect(h.manager.attach('a', () => {})!.buffer).toBe('banner\r\n1\r\n2\r\n3\r\n')
  })

  it('T17.01 the buffer keeps the last 1 MB and drops the oldest output', async () => {
    const h = await harness()
    await h.manager.open('a', 80, 24)
    const line = 'x'.repeat(1023) + '\n'
    for (let i = 0; i < 1100; i++) h.spawned[0]!.print(i === 0 ? 'FIRST' + line : line)
    const { buffer } = h.manager.attach('a', () => {})!
    expect(Buffer.byteLength(buffer)).toBeLessThanOrEqual(RING_BYTES)
    expect(Buffer.byteLength(buffer)).toBeGreaterThan(RING_BYTES - 2048)
    expect(buffer).not.toContain('FIRST')
  })

  it('T17.01 attach, onData and onExit are undefined when no terminal runs', async () => {
    const h = await harness()
    expect(h.manager.attach('a', () => {})).toBeUndefined()
    expect(h.manager.onData('a', () => {})).toBeUndefined()
    expect(h.manager.onExit('a', () => {})).toBeUndefined()
  })

  it('T17.01 onData and onExit tell every listener once, and a removed listener hears nothing', async () => {
    const h = await harness()
    await h.manager.open('a', 80, 24)
    const data: string[] = []
    const exits: number[] = []
    const stop = h.manager.onData('a', (d) => data.push(d))!
    h.manager.onExit('a', (code) => exits.push(code))
    h.spawned[0]!.print('one')
    stop()
    h.spawned[0]!.print('two')
    h.spawned[0]!.exit(3)
    expect(data).toEqual(['one'])
    expect(exits).toEqual([3])
  })

  it('T17.01 the chat holding the lock refuses open, and nothing starts (AC 5)', async () => {
    const h = await harness()
    h.lock.acquire('claude-a', 'chat')
    const result = await h.manager.open('a', 80, 24)
    expect(result).toMatchObject({ ok: false, status: 409, error: 'This session is already open in the chat' })
    expect(h.spawned).toHaveLength(0)
    expect(h.lock.holder('claude-a')).toBe('chat')
  })

  it('T17.01 an unknown session, a missing folder and a missing claude are refused with nothing started', async () => {
    const gone = path.join(folder, 'nowhere')
    const h = await harness([session({ cwd: gone })])
    expect(await h.manager.open('nope', 80, 24)).toMatchObject({ ok: false, status: 404 })
    expect(await h.manager.open('a', 80, 24)).toMatchObject({ ok: false, status: 422, error: expect.stringContaining("folder isn't on this machine") })
    const none = await harness([session()], { found: false })
    expect(await none.manager.open('a', 80, 24)).toMatchObject({ ok: false, status: 422, error: expect.stringContaining("isn't installed") })
    expect(h.spawned).toHaveLength(0)
    expect(none.spawned).toHaveLength(0)
    expect(none.lock.holder('claude-a')).toBeUndefined()
  })

  it('T17.01 known() says whether the store has the session', async () => {
    const h = await harness()
    expect(h.manager.known('a')).toBe(true)
    expect(h.manager.known('b')).toBe(false)
  })

  it('T17.01 a spawn that throws leaves no lock and no pid, and says so', async () => {
    const logged: string[] = []
    const h = await harness([session()], { log: (m) => logged.push(m) })
    const broken = createPtyManager({
      store: h.store,
      lock: h.lock,
      owned: h.owned,
      host: hostEnv({ ...process.env, CC_CLAUDE_HOME: home }),
      dataDir: path.join(home, 'data'),
      log: (m) => logged.push(m),
      spawnPty: async () => () => {
        throw new Error('no conpty')
      },
      locate: () => ({ path: '/fake/claude', found: true }),
    })
    expect(await broken.open('a', 80, 24)).toMatchObject({ ok: false, error: "Couldn't start Claude: Claude couldn't be started" })
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.record().pid).toBeUndefined()
    expect(logged.join('\n')).toContain('no conpty')
  })

  it('T17.01 a terminal whose pid cannot be recorded is killed and refused', async () => {
    const h = await harness()
    vi.spyOn(h.owned, 'register').mockRejectedValueOnce(new Error('no start time'))
    expect(await h.manager.open('a', 80, 24)).toMatchObject({ ok: false })
    expect(h.killTree).toHaveBeenCalledWith(h.spawned[0]!.pid, expect.anything())
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.lock.holder('claude-a')).toBeUndefined()
  })

  describe('close', () => {
    it('T17.01 Ctrl+C twice, then the tree is killed after 3 s, and the lock is free once it is gone (AC 7)', async () => {
      vi.useFakeTimers()
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      const closing = h.manager.close('a')
      expect(pty.written).toEqual(['\x03'])
      await vi.advanceTimersByTimeAsync(150)
      expect(pty.written).toEqual(['\x03', '\x03'])
      await vi.advanceTimersByTimeAsync(CLOSE_GRACE_MS - 200)
      expect(h.killTree).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(100)
      expect(h.killTree).toHaveBeenCalledWith(pty.pid, expect.anything())
      pty.exit(1)
      await closing
      expect(h.manager.isOpen('a')).toBe(false)
      expect(h.lock.holder('claude-a')).toBeUndefined()
      expect(h.record().pid).toBeUndefined()
    })

    it('T17.01 a terminal that leaves after the first Ctrl+C is not killed and gets no second one', async () => {
      vi.useFakeTimers()
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      pty.exitOn = '\x03'
      await h.manager.close('a')
      await vi.advanceTimersByTimeAsync(CLOSE_GRACE_MS + 500)
      expect(pty.written).toEqual(['\x03'])
      expect(h.killTree).not.toHaveBeenCalled()
      expect(h.lock.holder('claude-a')).toBeUndefined()
    })

    it('T17.01 a kill that brings no exit within 2 s still frees the session, within 5 s in all', async () => {
      vi.useFakeTimers()
      const logged: string[] = []
      const h = await harness([session()], { log: (m) => logged.push(m) })
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      const exits: number[] = []
      h.manager.onExit('a', (code) => exits.push(code))
      let done = false
      const closing = h.manager.close('a').then(() => (done = true))
      await vi.advanceTimersByTimeAsync(5000)
      await closing
      expect(done).toBe(true)
      expect(pty.killed).toBe(true)
      expect(exits).toEqual([-1])
      expect(h.manager.isOpen('a')).toBe(false)
      expect(h.lock.holder('claude-a')).toBeUndefined()
      expect(logged.join('\n')).toContain('did not report an exit')
    })

    it('T17.08 close releases the pty once after a successful tree kill (AC 3)', async () => {
      vi.useFakeTimers()
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      h.killTree.mockImplementationOnce(async () => {
        pty.exit(1)
        return true
      })
      const closing = h.manager.close('a')
      await vi.advanceTimersByTimeAsync(CLOSE_GRACE_MS + 200)
      await closing
      expect(h.killTree).toHaveBeenCalledTimes(1)
      expect(pty.kills).toBe(1)
    })

    it('T17.08 a natural exit releases the pty once (AC 2)', async () => {
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      pty.exit(0)
      expect(pty.kills).toBe(1)
      expect(h.killTree).not.toHaveBeenCalled()
    })

    it('T17.08 a start that fails after the spawn releases the pty once', async () => {
      const h = await harness()
      vi.spyOn(h.owned, 'register').mockRejectedValueOnce(new Error('no start time'))
      await h.manager.open('a', 80, 24)
      expect(h.spawned[0]!.kills).toBe(1)
    })

    it('T17.08 releasing twice is harmless: a throwing kill is swallowed and closing again resolves (AC 4)', async () => {
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const pty = h.spawned[0]!
      pty.killThrows = true
      pty.exit(0)
      pty.exit(0)
      await h.manager.close('a')
      await h.manager.close('a')
      expect(pty.kills).toBe(1)
      expect(h.killTree).not.toHaveBeenCalled()
      expect(h.manager.isOpen('a')).toBe(false)
    })

    it('T17.08 closing one terminal leaves another open and running (AC 5)', async () => {
      vi.useFakeTimers()
      const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })])
      await h.manager.open('a', 80, 24)
      await h.manager.open('b', 80, 24)
      const [first, second] = h.spawned as [FakePty, FakePty]
      first.exitOn = ''
      await h.manager.close('a')
      const got: string[] = []
      h.manager.onData('b', (data) => got.push(data))
      second.print('still here')
      expect(h.manager.isOpen('b')).toBe(true)
      expect(second.kills).toBe(0)
      expect(got).toEqual(['still here'])
      expect(h.manager.write('b', 'x')).toBe(true)
    })

    describe('T17.08 the console host (Windows)', () => {
      it('a natural exit ends the console host created inside the spawn call (AC 2)', async () => {
        const h = await harness([session()], { platform: 'win32' })
        await h.manager.open('a', 80, 24)
        h.consoleHosts.push({ pid: 4242, createdAt: h.spawnedAt[0]! })
        h.spawned[0]!.exit(0)
        await vi.waitFor(() => expect(h.killPid).toHaveBeenCalledTimes(1))
        expect(h.killPid).toHaveBeenCalledWith(4242)
        expect(h.listChildren).toHaveBeenCalledWith(process.pid, 'conhost.exe', expect.anything())
      })

      it('a close by the app ends it after the tree kill (AC 1)', async () => {
        vi.useFakeTimers()
        const h = await harness([session()], { platform: 'win32' })
        await h.manager.open('a', 80, 24)
        h.consoleHosts.push({ pid: 4242, createdAt: h.spawnedAt[0]! })
        h.killTree.mockImplementationOnce(async () => {
          h.spawned[0]!.exit(1)
          return true
        })
        const closing = h.manager.close('a')
        await vi.advanceTimersByTimeAsync(CLOSE_GRACE_MS + 200)
        await closing
        await vi.waitFor(() => expect(h.killPid).toHaveBeenCalledWith(4242))
        expect(h.killPid).toHaveBeenCalledTimes(1)
      })

      it('a start that fails after the spawn ends it too', async () => {
        const h = await harness([session()], { platform: 'win32' })
        h.consoleHosts.push({ pid: 4242, createdAt: Date.now() })
        vi.spyOn(h.owned, 'register').mockRejectedValueOnce(new Error('no start time'))
        await h.manager.open('a', 80, 24)
        await vi.waitFor(() => expect(h.killPid).toHaveBeenCalledWith(4242))
      })

      it('leaves a console host that was created outside the spawn call, such as another terminal or a reused pid (AC 5)', async () => {
        const h = await harness([session()], { platform: 'win32' })
        await h.manager.open('a', 80, 24)
        h.consoleHosts.push({ pid: 1, createdAt: h.spawnedAt[0]! - 60_000 }, { pid: 2, createdAt: h.spawnedAt[0]! + 60_000 })
        h.spawned[0]!.exit(0)
        await vi.waitFor(() => expect(h.listChildren).toHaveBeenCalled())
        await Promise.resolve()
        expect(h.killPid).not.toHaveBeenCalled()
      })

      it('ends nothing when two hosts fit the window', async () => {
        const h = await harness([session()], { platform: 'win32' })
        await h.manager.open('a', 80, 24)
        h.consoleHosts.push({ pid: 1, createdAt: h.spawnedAt[0]! }, { pid: 2, createdAt: h.spawnedAt[0]! })
        h.spawned[0]!.exit(0)
        await vi.waitFor(() => expect(h.listChildren).toHaveBeenCalled())
        await Promise.resolve()
        expect(h.killPid).not.toHaveBeenCalled()
      })

      it('a listing or a kill that fails is swallowed (AC 4)', async () => {
        const h = await harness([session()], { platform: 'win32' })
        await h.manager.open('a', 80, 24)
        h.consoleHosts.push({ pid: 4242, createdAt: h.spawnedAt[0]! })
        h.killPid.mockImplementationOnce(() => {
          throw new Error('ESRCH')
        })
        h.spawned[0]!.exit(0)
        await vi.waitFor(() => expect(h.killPid).toHaveBeenCalledTimes(1))
        h.listChildren.mockRejectedValueOnce(new Error('powershell failed'))
        await h.manager.open('a', 80, 24)
        h.spawned[1]!.exit(0)
        await vi.waitFor(() => expect(h.listChildren).toHaveBeenCalledTimes(2))
        await h.manager.close('a')
        expect(h.manager.isOpen('a')).toBe(false)
      })

      it('macOS and Linux never list or kill a process', async () => {
        for (const platform of ['darwin', 'linux'] as const) {
          const h = await harness([session()], { platform })
          await h.manager.open('a', 80, 24)
          h.spawned[0]!.exit(0)
          await Promise.resolve()
          expect(h.listChildren).not.toHaveBeenCalled()
          expect(h.killPid).not.toHaveBeenCalled()
        }
      })
    })

    it('T17.01 an open that arrives while the terminal closes waits, then starts a new one', async () => {
      vi.useFakeTimers()
      const h = await harness()
      await h.manager.open('a', 80, 24)
      const closing = h.manager.close('a')
      const reopened = h.manager.open('a', 80, 24)
      h.spawned[0]!.exit(0)
      await closing
      await vi.advanceTimersByTimeAsync(0)
      expect(await reopened).toEqual({ ok: true })
      expect(h.spawned).toHaveLength(2)
    })

    it('T17.01 closeAll closes every terminal; closing a session with none is fine', async () => {
      vi.useFakeTimers()
      const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })])
      await h.manager.open('a', 80, 24)
      await h.manager.open('b', 80, 24)
      for (const pty of h.spawned) pty.exitOn = '\x03'
      await h.manager.closeAll()
      expect(h.manager.isOpen('a') || h.manager.isOpen('b')).toBe(false)
      await h.manager.close('a')
    })
  })

  it('T17.01 CC_PTY_LOG gets every chunk of output', async () => {
    const log = path.join(home, 'pty.log')
    const h = await harness([session()], { env: { CC_PTY_LOG: log } })
    await h.manager.open('a', 80, 24)
    h.spawned[0]!.print('one\r\n')
    h.spawned[0]!.print('two\r\n')
    expect(readFileSync(log, 'utf8')).toBe('one\r\ntwo\r\n')
  })
})

describe('terminal accounts (T21.03)', () => {
  const WORK = 'acc-work0001'
  const accountHome = () => path.join(home, 'data', 'claude-accounts', WORK, 'home')
  const setup = (h: Awaited<ReturnType<typeof harness>>, signedIn: 'yes' | 'no' = 'yes') => h.store.apply((draft) => void (draft.settings.claudeAccounts = [{ id: WORK, label: 'Work', addedAt: 1, signedIn }]))

  it('T21.03 the terminal env has the account home and CC_APP_SESSION (AC 2)', async () => {
    const h = await harness([session({ id: 'app-1', accountId: WORK })], { env: { ANTHROPIC_API_KEY: 'sk-secret', CLAUDE_CONFIG_DIR: 'C:\\x' } })
    setup(h)
    await h.manager.open('app-1', 80, 24)
    const env = h.spawned[0]!.options.env
    expect(env.CLAUDE_CONFIG_DIR).toBe(accountHome())
    expect(env.CC_APP_SESSION).toBe('app-1')
    expect(env).not.toHaveProperty('ANTHROPIC_API_KEY')
  })

  it('T21.03 System default adds no CLAUDE_CONFIG_DIR and keeps an inherited one (AC 8)', async () => {
    const inherited = await harness([session()], { env: { CLAUDE_CONFIG_DIR: 'C:\\x' } })
    await inherited.manager.open('a', 80, 24)
    expect(inherited.spawned[0]!.options.env.CLAUDE_CONFIG_DIR).toBe('C:\\x')
  })

  it('T21.05 the sign-in check runs with the session account before the account is read, so a check can sign it out', async () => {
    const seen: string[] = []
    const check = async (accountId: string) => {
      seen.push(accountId)
      h.store.apply((draft) => void (draft.settings.claudeAccounts![0]!.signedIn = 'no'))
    }
    const h = await harness([session({ accountId: WORK })], { beforeLaunch: check })
    setup(h)
    expect(await h.manager.open('a', 80, 24)).toMatchObject({ ok: false, code: 'account-signed-out', accountId: WORK })
    expect(seen).toEqual([WORK])
    expect(h.spawned).toHaveLength(0)
  })

  it('T21.03 a session with a transcript in the account home is resumed', async () => {
    const dir = path.join(accountHome(), 'projects', 'some-project')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'claude-a.jsonl'), '')
    const h = await harness([session({ accountId: WORK })])
    setup(h)
    await h.manager.open('a', 80, 24)
    expect(h.spawned[0]!.args.slice(0, 2)).toEqual(['--resume', 'claude-a'])
  })

  it('T21.03 a signed-out account starts no terminal and takes no lock (AC 5)', async () => {
    const h = await harness([session({ accountId: WORK })])
    setup(h, 'no')
    expect(await h.manager.open('a', 80, 24)).toMatchObject({ ok: false, status: 409, code: 'account-signed-out', accountId: WORK })
    expect(h.spawned).toHaveLength(0)
    expect(h.lock.acquire('claude-a', 'chat')).toMatchObject({ ok: true })
  })
})
