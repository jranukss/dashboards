import { EventEmitter } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { controlPath, PROTOCOL, ProbeError, startControl } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import { ensureHelper, HelperError, openWatch, parsePush, readActivity, readHello, stopAndWait, superviseHelper, watchOutdated } from './helper.ts'
import type { EnsureOptions, Helper, HelperExit, HelperPush, SuperviseOptions } from './helper.ts'

const dirs: string[] = []
const closers: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pipeFor(label: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-helper-'))
  dirs.push(dir)
  return controlPath(dir, { CC_HOST_PIPE: `test-${process.pid}-${label}-${path.basename(dir)}` })
}

const hello: Hello = { version: '0.0.0', protocol: PROTOCOL, pid: 4242, startedAt: 1, port: 5555 }
const never = new Promise<HelperExit>(() => {})

async function own(pipe: string, answer: Hello | undefined = hello) {
  const control = await startControl(pipe, { hello: () => answer, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }) })
  if (!control.listening) throw new Error('the pipe was taken')
  closers.push(control.close)
}

describe('readHello', () => {
  it('reads the port from hello', async () => {
    const pipe = pipeFor('port')
    await own(pipe)
    expect((await readHello(pipe, 2000, never)).port).toBe(5555)
  })

  it('waits for a pipe that appears late', async () => {
    const pipe = pipeFor('late')
    setTimeout(() => void own(pipe), 300)
    expect((await readHello(pipe, 3000, never)).port).toBe(5555)
  })

  it('times out with a reason when nothing answers', async () => {
    await expect(readHello(pipeFor('silent'), 1000, never)).rejects.toThrow(/^it did not answer within 1 seconds/)
  })

  it('gives the helper exit as the reason', async () => {
    const exited = Promise.resolve<HelperExit>({ code: 1, signal: null })
    await expect(readHello(pipeFor('exit'), 5000, exited)).rejects.toThrow('it exited with code 1')
  })
})

describe('ensureHelper', () => {
  const absent = () => new ProbeError('absent', 'No helper is listening')

  function fakeChild(pid?: number) {
    const child = Object.assign(new EventEmitter(), { pid, unref: vi.fn(), kill: vi.fn(() => true) })
    const spawn = vi.fn(() => child)
    return { child, spawn, start: spawn as unknown as NonNullable<EnsureOptions['start']> }
  }

  function options(over: Partial<EnsureOptions>): EnsureOptions {
    return { execPath: 'C:/app/electron.exe', hostEntry: 'C:/app/out/main/host.js', pipe: 'fake', env: { CC_DATA: 'C:/data' }, timeoutMs: 2000, stopWaitMs: 1000, ...over }
  }

  it('adopts a helper that answers on the same protocol and starts nothing', async () => {
    const { spawn, start } = fakeChild()
    const helper = await ensureHelper(options({ ask: () => Promise.resolve(hello), start }))
    expect(helper).toEqual({ hello, adopted: true })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('adopts a real helper on the pipe (same pid)', async () => {
    const pipe = pipeFor('adopt')
    await own(pipe)
    const { spawn, start } = fakeChild()
    const helper = await ensureHelper(options({ pipe, start }))
    expect(helper.hello).toEqual(hello)
    expect(helper.adopted).toBe(true)
    expect(spawn).not.toHaveBeenCalled()
  })

  it('spawns a detached helper when nothing listens, and unrefs it', async () => {
    const { child, spawn, start } = fakeChild()
    const ask = vi.fn<(pipe: string) => Promise<Hello>>().mockRejectedValueOnce(absent()).mockRejectedValueOnce(absent()).mockResolvedValue(hello)
    const helper = await ensureHelper(options({ ask, start }))
    expect(helper).toEqual({ hello, adopted: false })
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn).toHaveBeenCalledWith(
      'C:/app/electron.exe',
      ['C:/app/out/main/host.js'],
      expect.objectContaining({ detached: true, stdio: 'ignore', windowsHide: true, env: { CC_DATA: 'C:/data', ELECTRON_RUN_AS_NODE: '1' } }),
    )
    expect(child.unref).toHaveBeenCalled()
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('stops a helper of another protocol, waits for the pipe to go, and starts a new one', async () => {
    const { spawn, start } = fakeChild()
    const old: Hello = { ...hello, protocol: 99, version: '0.0.1' }
    const calls: string[] = []
    const ask = vi.fn(() => {
      calls.push('ask')
      // The old helper answers the probe and one wait poll, the pipe is then free for two asks, then the new helper answers.
      const n = calls.filter((c) => c === 'ask').length
      if (n <= 2) return Promise.resolve(old)
      return n <= 4 ? Promise.reject(absent()) : Promise.resolve(hello)
    })
    const stop = vi.fn(() => {
      calls.push('stop')
      return Promise.resolve()
    })
    const helper = await ensureHelper(options({ ask, stop, start }))
    expect(helper).toEqual({ hello, adopted: false })
    expect(stop).toHaveBeenCalledTimes(1)
    expect(calls.indexOf('stop')).toBeLessThan(calls.lastIndexOf('ask'))
    expect(spawn).toHaveBeenCalledTimes(1)
  })

  it('does not start a helper when the old one will not leave', async () => {
    const { spawn, start } = fakeChild()
    const old: Hello = { ...hello, protocol: 99 }
    await expect(ensureHelper(options({ ask: () => Promise.resolve(old), stop: () => Promise.resolve(), stopWaitMs: 300, start }))).rejects.toThrow(/did not stop/)
    expect(spawn).not.toHaveBeenCalled()
  })

  it('a probe timeout is not death: the reason is reported and no helper is started', async () => {
    const { spawn, start } = fakeChild()
    const ask = () => Promise.reject(new ProbeError('cannot-tell', 'The helper did not answer in time'))
    const failure = await ensureHelper(options({ ask, start })).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(HelperError)
    expect(failure).toMatchObject({ kind: 'cannot-tell', message: 'The helper did not answer in time' })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('waits for a helper that is still starting instead of starting another', async () => {
    const { spawn, start } = fakeChild()
    const ask = vi.fn<(pipe: string) => Promise<Hello>>().mockRejectedValueOnce(new ProbeError('starting', 'starting')).mockResolvedValue(hello)
    expect(await ensureHelper(options({ ask, start }))).toEqual({ hello, adopted: true })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('ends a new helper that never answers, and says why', async () => {
    const { child, start } = fakeChild()
    const ask = () => Promise.reject(absent())
    const failure = await ensureHelper(options({ ask, start, timeoutMs: 300 })).catch((e: unknown) => e)
    expect(failure).toMatchObject({ kind: 'start-failed' })
    expect((failure as Error).message).toMatch(/^it did not answer within/)
    expect(child.kill).toHaveBeenCalled()
  })

  it('reports a helper that exits early', async () => {
    const { child, start } = fakeChild()
    const started = ensureHelper(options({ ask: () => Promise.reject(absent()), start, timeoutMs: 5000 })).catch((e: unknown) => e)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('exit', 1, null)
    expect(await started).toMatchObject({ kind: 'start-failed', message: 'it exited with code 1' })
  })

  it('reports a helper that cannot be started at all', async () => {
    const { child, start } = fakeChild()
    const started = ensureHelper(options({ ask: () => Promise.reject(absent()), start, timeoutMs: 5000 })).catch((e: unknown) => e)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('error', new Error('spawn electron.exe ENOENT'))
    expect(await started).toMatchObject({ kind: 'start-failed', message: 'it could not be started: spawn electron.exe ENOENT' })
  })

  it('launch logs the pid and the exit when the new helper exits before hello', async () => {
    const { child, start } = fakeChild(4321)
    const log = vi.fn()
    const started = ensureHelper(options({ ask: () => Promise.reject(absent()), start, log, timeoutMs: 5000 })).catch((e: unknown) => e)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('exit', 1, null)
    expect(await started).toMatchObject({ kind: 'start-failed' })
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0][0]).toContain('4321')
    expect(log.mock.calls[0][0]).toContain('exited with code 1')
  })

  it('launch logs a helper that never answers and still ends it', async () => {
    const { child, start } = fakeChild(4321)
    const log = vi.fn()
    await expect(ensureHelper(options({ ask: () => Promise.reject(absent()), start, log, timeoutMs: 300 }))).rejects.toMatchObject({ kind: 'start-failed' })
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0][0]).toContain('4321')
    expect(log.mock.calls[0][0]).toContain('did not answer within')
    expect(child.kill).toHaveBeenCalled()
  })

  it('launch logs a spawn error with no pid', async () => {
    const { child, start } = fakeChild()
    const log = vi.fn()
    const started = ensureHelper(options({ ask: () => Promise.reject(absent()), start, log, timeoutMs: 5000 })).catch((e: unknown) => e)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('error', new Error('spawn ENOENT'))
    await started
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0][0]).toContain('no pid')
    expect(log.mock.calls[0][0]).toContain('could not be started: spawn ENOENT')
  })

  it('no log when the helper answers, or when log is left out', async () => {
    const log = vi.fn()
    await ensureHelper(options({ ask: () => Promise.resolve(hello), start: fakeChild(4321).start, log }))
    const ask = vi.fn<(pipe: string) => Promise<Hello>>().mockRejectedValueOnce(absent()).mockRejectedValueOnce(absent()).mockResolvedValue(hello)
    await ensureHelper(options({ ask, start: fakeChild(4321).start, log }))
    expect(log).not.toHaveBeenCalled()
    await expect(ensureHelper(options({ ask: () => Promise.reject(absent()), start: fakeChild(4321).start, timeoutMs: 300 }))).rejects.toMatchObject({ kind: 'start-failed' })
  })
})

describe('ensureHelper: a helper of another version (T20.03)', () => {
  const absent = () => new ProbeError('absent', 'No helper is listening')
  const old: Hello = { ...hello, version: '1.0.0' }
  const fresh: Hello = { ...hello, version: '2.0.0', pid: 5151 }

  function fakeChild() {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn(), kill: vi.fn(() => true) })
    const spawn = vi.fn(() => child)
    return { spawn, start: spawn as unknown as NonNullable<EnsureOptions['start']> }
  }

  /** The old helper answers until it has been told to stop; then the pipe is free for two asks, then the new helper answers. */
  function pipeOf(helpers: { old: Hello; fresh: Hello }) {
    let stopped = false
    let freeAsks = 0
    const stop = vi.fn(async () => void (stopped = true))
    const ask = vi.fn(async () => {
      if (!stopped) return helpers.old
      if (freeAsks++ < 2) throw absent()
      return helpers.fresh
    })
    return { ask, stop }
  }

  const options = (over: Partial<EnsureOptions>): EnsureOptions => ({ execPath: 'C:/app/electron.exe', hostEntry: 'C:/app/out/main/host.js', pipe: 'fake', env: {}, timeoutMs: 2000, stopWaitMs: 1000, version: '2.0.0', ...over })

  it('the same version is adopted without looking at what it is doing', async () => {
    const { spawn, start } = fakeChild()
    const activity = vi.fn(async () => 0)
    const helper = await ensureHelper(options({ ask: () => Promise.resolve({ ...hello, version: '2.0.0' }), activity, start }))
    expect(helper).toEqual({ hello: { ...hello, version: '2.0.0' }, adopted: true })
    expect(activity).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
  })

  it('an idle helper of another version is stopped and replaced silently (AC 3)', async () => {
    const { spawn, start } = fakeChild()
    const { ask, stop } = pipeOf({ old, fresh })
    const helper = await ensureHelper(options({ ask, stop, start, activity: async () => 0 }))
    expect(stop).toHaveBeenCalledTimes(1)
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(helper).toEqual({ hello: fresh, adopted: false })
    expect(helper.outdated).toBeUndefined()
  })

  it('a busy helper of another version is adopted and flagged, and nothing is stopped (AC 4)', async () => {
    const { spawn, start } = fakeChild()
    const { ask, stop } = pipeOf({ old, fresh })
    const helper = await ensureHelper(options({ ask, stop, start, activity: async () => 2 }))
    expect(helper).toEqual({ hello: old, adopted: true, outdated: { sessions: 2 } })
    expect(stop).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
  })

  it('a helper whose activity cannot be read is treated as busy: it is kept and flagged (negative: nothing is stopped on a guess)', async () => {
    const { spawn, start } = fakeChild()
    const { ask, stop } = pipeOf({ old, fresh })
    const helper = await ensureHelper(options({ ask, stop, start, activity: async () => undefined }))
    expect(helper).toEqual({ hello: old, adopted: true, outdated: { sessions: 0 } })
    expect(stop).not.toHaveBeenCalled()
    expect(spawn).not.toHaveBeenCalled()
  })

  it('with no version to compare against, any helper of this protocol is adopted', async () => {
    const { start } = fakeChild()
    const helper = await ensureHelper(options({ version: undefined, ask: () => Promise.resolve(old), start }))
    expect(helper).toEqual({ hello: old, adopted: true })
  })
})

describe('readActivity (T20.03)', () => {
  /** A local server that answers `GET /api/host` with `body` and `status`. */
  async function serving(status: number, body: string): Promise<Hello> {
    const server = createServer((_req, res) => res.writeHead(status, { 'content-type': 'application/json' }).end(body))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    closers.push(() => new Promise((done) => (server.closeAllConnections(), server.close(() => done()))))
    return { ...hello, port: (server.address() as AddressInfo).port }
  }

  it('reads how many sessions the helper works or waits on', async () => {
    expect(await readActivity(await serving(200, '{"activeSessions":3}'))).toBe(3)
    expect(await readActivity(await serving(200, '{"activeSessions":0}'))).toBe(0)
  })

  it('answers undefined when the helper has no such route, sends nonsense, or does not answer (negative)', async () => {
    expect(await readActivity(await serving(404, '{"error":"Not found"}'))).toBeUndefined()
    expect(await readActivity(await serving(200, '{"activeSessions":"many"}'))).toBeUndefined()
    expect(await readActivity(await serving(200, 'not json'))).toBeUndefined()
    expect(await readActivity({ ...hello, port: 1 })).toBeUndefined()
  })
})

describe('watchOutdated (T20.03)', () => {
  afterEach(() => vi.useRealTimers())

  function watching(reads: Array<number | undefined>) {
    vi.useFakeTimers()
    const read = vi.fn(async () => reads.shift())
    const replace = vi.fn(async () => {})
    const onChange = vi.fn()
    const watch = watchOutdated({ sessions: 2, read, replace, onChange })
    return { watch, read, replace, onChange }
  }

  it('starts with the flag up, re-checks every 30 s, and replaces the helper silently when it has become idle, then clears the flag (AC 4a)', async () => {
    const { read, replace, onChange } = watching([2, 1, 0])
    expect(onChange).toHaveBeenLastCalledWith({ pending: true, sessions: 2 })
    await vi.advanceTimersByTimeAsync(29_999)
    expect(read).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(read).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
    // The count shown follows what the old helper is still doing.
    await vi.advanceTimersByTimeAsync(30_000)
    expect(onChange).toHaveBeenLastCalledWith({ pending: true, sessions: 1 })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(replace).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith({ pending: false, sessions: 0 })
    // It is done: no more reads.
    await vi.advanceTimersByTimeAsync(120_000)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('a helper that cannot be read is left alone (negative)', async () => {
    const { read, replace } = watching([undefined, undefined])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(read).toHaveBeenCalledTimes(2)
    expect(replace).not.toHaveBeenCalled()
  })

  it('stop() ends the checks: Restart now was pressed, or the app is closing', async () => {
    const { watch, read } = watching([0])
    watch.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(read).not.toHaveBeenCalled()
  })

  it('a replace that fails keeps the flag up and tries again at the next check', async () => {
    vi.useFakeTimers()
    const replace = vi.fn().mockRejectedValueOnce(new Error('did not stop')).mockResolvedValue(undefined)
    const onChange = vi.fn()
    watchOutdated({ sessions: 1, read: async () => 0, replace, onChange })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(replace).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith({ pending: true, sessions: 1 })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(replace).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith({ pending: false, sessions: 0 })
  })
})

describe('stopAndWait (T20.03)', () => {
  const absent = () => new ProbeError('absent', 'No helper is listening')

  it('asks the helper to stop and resolves once the pipe is free', async () => {
    let polls = 0
    const stop = vi.fn(async () => {})
    const ask = vi.fn(async () => {
      if (polls++ < 2) return hello
      throw absent()
    })
    await stopAndWait('p', { stop, ask, waitMs: 2000 })
    expect(stop).toHaveBeenCalledTimes(1)
    expect(polls).toBe(3)
  })

  it('resolves at once when nothing listens', async () => {
    const stop = vi.fn().mockRejectedValue(absent())
    await stopAndWait('p', { stop, ask: () => Promise.reject(absent()), waitMs: 500 })
  })

  it('says so when the helper is still there after the wait', async () => {
    await expect(stopAndWait('p', { stop: async () => {}, ask: async () => hello, waitMs: 300 })).rejects.toThrow(/did not stop/)
  })

  it('a helper that cannot be told is reported, not waited for (negative)', async () => {
    const stop = vi.fn().mockRejectedValue(new ProbeError('cannot-tell', 'EPERM'))
    await expect(stopAndWait('p', { stop, ask: async () => hello, waitMs: 300 })).rejects.toThrow('EPERM')
  })
})

describe('superviseHelper (T20.02)', () => {
  const found: Helper = { hello, adopted: false }

  /** A supervisor on fake timers whose pipe watches the test closes by hand. */
  function supervised(over: Partial<SuperviseOptions> = {}) {
    vi.useFakeTimers()
    const closes: Array<() => void> = []
    const ensure = vi.fn(async () => found)
    const onRestarted = vi.fn()
    const onGiveUp = vi.fn()
    const supervisor = superviseHelper({ pipe: 'p', ensure, watch: (_pipe, onClose) => (closes.push(onClose), { close: vi.fn() }), onRestarted, onGiveUp, ...over })
    /** The helper dies: the pipe closes. */
    const die = () => closes.at(-1)!()
    return { supervisor, ensure, onRestarted, onGiveUp, die, watches: () => closes.length }
  }
  afterEach(() => vi.useRealTimers())

  it('restarts on pipe close, at most 3 times in 60 s, then reports (AC 1, AC 5)', async () => {
    const { ensure, onRestarted, onGiveUp, die, watches } = supervised()
    expect(watches()).toBe(1)

    // The first death: nothing before 500 ms, a restart at 500 ms, and the new helper is watched.
    die()
    await vi.advanceTimersByTimeAsync(499)
    expect(ensure).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(onRestarted).toHaveBeenCalledWith(found)
    expect(watches()).toBe(2)

    for (const restarts of [2, 3]) {
      await vi.advanceTimersByTimeAsync(5000)
      die()
      await vi.advanceTimersByTimeAsync(500)
      expect(ensure).toHaveBeenCalledTimes(restarts)
    }

    // The fourth death inside the minute: no restart, and the reason is given once.
    await vi.advanceTimersByTimeAsync(5000)
    die()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ensure).toHaveBeenCalledTimes(3)
    expect(onGiveUp).toHaveBeenCalledTimes(1)
    expect(onGiveUp).toHaveBeenCalledWith('keeps-stopping', expect.stringContaining('3'))
    expect(watches()).toBe(4)
  })

  it('deaths more than 60 s apart do not add up (negative: no false give-up)', async () => {
    const { ensure, onGiveUp, die } = supervised()
    for (let n = 1; n <= 6; n++) {
      die()
      await vi.advanceTimersByTimeAsync(500)
      expect(ensure).toHaveBeenCalledTimes(n)
      await vi.advanceTimersByTimeAsync(61_000)
    }
    expect(onGiveUp).not.toHaveBeenCalled()
  })

  it('a close that main asked for is not a crash', async () => {
    const { supervisor, ensure, onGiveUp, die } = supervised()
    supervisor.expectExit()
    die()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(ensure).not.toHaveBeenCalled()
    expect(onGiveUp).not.toHaveBeenCalled()
  })

  it('T20.06 a close while held is not a crash; releasing after it resumes the normal rules and restarts the helper', async () => {
    const { supervisor, ensure, onGiveUp, die } = supervised()
    const release = supervisor.hold()
    die()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(ensure).not.toHaveBeenCalled()
    expect(onGiveUp).not.toHaveBeenCalled()
    release()
    await vi.advanceTimersByTimeAsync(500)
    expect(ensure).toHaveBeenCalledTimes(1)
  })

  it('T20.06 releasing a hold while the helper lives changes nothing, and a later close is a crash again', async () => {
    const { supervisor, ensure, die } = supervised()
    supervisor.hold()()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(ensure).not.toHaveBeenCalled()
    die()
    await vi.advanceTimersByTimeAsync(500)
    expect(ensure).toHaveBeenCalledTimes(1)
  })

  it('stop() ends the watch: a later close restarts nothing', async () => {
    const { supervisor, ensure, die } = supervised()
    supervisor.stop()
    die()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(ensure).not.toHaveBeenCalled()
  })

  it('a restart that fails gives up with the reason it gave', async () => {
    const ensure = vi.fn().mockRejectedValue(new HelperError('start-failed', 'it exited with code 1'))
    const { onGiveUp, onRestarted, die } = supervised({ ensure })
    die()
    await vi.advanceTimersByTimeAsync(500)
    expect(onGiveUp).toHaveBeenCalledWith('start-failed', 'it exited with code 1')
    expect(onRestarted).not.toHaveBeenCalled()
  })

  it('T20.03 replace stops the old helper, starts another at once, watches it and tells main; it is not a crash', async () => {
    const closeOld = vi.fn()
    const closes: Array<() => void> = []
    const stopOld = vi.fn(async () => {})
    const { supervisor, ensure, onRestarted, onGiveUp } = supervised({ watch: (_pipe, onClose) => (closes.push(onClose), { close: closeOld }) })
    const helper = await supervisor.replace(stopOld)
    expect(closeOld).toHaveBeenCalledTimes(1)
    expect(stopOld).toHaveBeenCalledTimes(1)
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(helper).toBe(found)
    expect(onRestarted).toHaveBeenCalledWith(found)
    // The new helper is watched: its death is a crash like any other.
    expect(closes).toHaveLength(2)
    // Five more in a minute never give up: they were asked for.
    for (let n = 0; n < 5; n++) await supervisor.replace(stopOld)
    expect(onGiveUp).not.toHaveBeenCalled()
  })

  it('T20.03 replace that fails gives up with the reason, and rejects', async () => {
    const ensure = vi.fn().mockRejectedValue(new HelperError('start-failed', 'it exited with code 1'))
    const { supervisor, onGiveUp, onRestarted } = supervised({ ensure })
    await expect(supervisor.replace(async () => {})).rejects.toThrow('it exited with code 1')
    expect(onGiveUp).toHaveBeenCalledWith('start-failed', 'it exited with code 1')
    expect(onRestarted).not.toHaveBeenCalled()
  })

  it('T20.05 retry after a give-up forgets the deaths once, starts and watches a helper, and tells main (AC 4)', async () => {
    const { supervisor, ensure, onRestarted, onGiveUp, die, watches } = supervised()
    for (let n = 0; n < 4; n++) {
      die()
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(onGiveUp).toHaveBeenCalledTimes(1)
    const before = ensure.mock.calls.length
    expect(await supervisor.retry()).toBe(found)
    expect(ensure).toHaveBeenCalledTimes(before + 1)
    expect(onRestarted).toHaveBeenLastCalledWith(found)
    const watched = watches()
    // The count starts again: three more deaths restart, the fourth gives up again.
    for (let n = 0; n < 3; n++) {
      die()
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(onGiveUp).toHaveBeenCalledTimes(1)
    die()
    await vi.advanceTimersByTimeAsync(500)
    expect(onGiveUp).toHaveBeenCalledTimes(2)
    expect(watched).toBeGreaterThan(1)
  })

  it('T20.05 retry that fails rejects with the reason, reports nothing through onGiveUp and starts no watch (negative)', async () => {
    const ensure = vi.fn().mockRejectedValue(new HelperError('cannot-tell', 'access denied'))
    const { supervisor, onGiveUp, onRestarted, watches } = supervised({ ensure })
    const before = watches()
    await expect(supervisor.retry()).rejects.toThrow('access denied')
    expect(onGiveUp).not.toHaveBeenCalled()
    expect(onRestarted).not.toHaveBeenCalled()
    expect(watches()).toBe(before)
  })

  it('works with no window: nothing here asks for one (macOS keeps running windowless)', async () => {
    const { ensure, onRestarted, die } = supervised()
    die()
    await vi.advanceTimersByTimeAsync(500)
    expect(ensure).toHaveBeenCalled()
    expect(onRestarted).toHaveBeenCalled()
  })
})

describe('openWatch (T20.02)', () => {
  it('calls back when the helper closes the pipe, once', async () => {
    const pipe = pipeFor('watch')
    const control = await startControl(pipe, { hello: () => hello, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }) })
    if (!control.listening) throw new Error('the pipe was taken')
    const closed = vi.fn()
    const watch = openWatch(pipe, closed)
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(closed).not.toHaveBeenCalled()
    await control.close()
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1))
    watch.close()
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('calls back when nothing listens at all', async () => {
    const closed = vi.fn()
    openWatch(pipeFor('nobody'), closed)
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1))
  })

  it('close() ends the watch without a callback', async () => {
    const pipe = pipeFor('quiet')
    await own(pipe)
    const closed = vi.fn()
    const watch = openWatch(pipe, closed)
    await new Promise((resolve) => setTimeout(resolve, 150))
    watch.close()
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(closed).not.toHaveBeenCalled()
  })
})

describe('T20.09 the subscription on the watch', () => {
  it('parsePush reads the three pushes and nothing else', () => {
    expect(parsePush('{"cmd":"attention","waiting":2,"working":3,"notify":true}')).toEqual({ cmd: 'attention', waiting: 2, working: 3, notify: true })
    expect(parsePush('{"cmd":"exiting","reason":"idle"}')).toEqual({ cmd: 'exiting', reason: 'idle' })
    expect(parsePush('{"cmd":"notify","kind":"finished","sessionId":"s1","taskId":"t1","title":"Fix","archived":false}')).toEqual({ cmd: 'notify', kind: 'finished', sessionId: 's1', taskId: 't1', title: 'Fix', archived: false })
    expect(parsePush('{"cmd":"notify","kind":"waiting","sessionId":"s1","title":"Fix","archived":true}')).toEqual({ cmd: 'notify', kind: 'waiting', sessionId: 's1', title: 'Fix', archived: true })
    expect(parsePush('{"cmd":"notify","kind":"waiting","sessionId":"s1","title":"Fix","project":"Site","line":"Run `ls`?","archived":false}')).toEqual({ cmd: 'notify', kind: 'waiting', sessionId: 's1', title: 'Fix', project: 'Site', line: 'Run `ls`?', archived: false })
    expect(parsePush('{"cmd":"notify","kind":"waiting","sessionId":"s1","title":"Fix","project":5,"archived":false}')).toBeUndefined()
    for (const bad of ['nope', 'null', '5', '{}', '{"cmd":"attention","waiting":-1,"working":0,"notify":true}', '{"cmd":"attention","waiting":1.5,"working":0,"notify":true}', '{"cmd":"attention","waiting":1,"working":0}', '{"cmd":"exiting","reason":"crash"}', '{"cmd":"notify","kind":"other","sessionId":"s","title":"t","archived":false}', '{"error":"Unknown command"}']) {
      expect(parsePush(bad), bad).toBeUndefined()
    }
  })

  it('openWatch with onPush subscribes, passes the snapshot and later pushes in order, and exiting arrives before the close (AC 1, AC 5)', async () => {
    const pipe = pipeFor('push')
    const snapshot = { cmd: 'attention', waiting: 1, working: 1, notify: false }
    const control = await startControl(pipe, { hello: () => hello, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }), attention: () => snapshot })
    if (!control.listening) throw new Error('the pipe was taken')
    const order: string[] = []
    const pushes: HelperPush[] = []
    const watch = openWatch(
      pipe,
      () => order.push('closed'),
      (push) => (order.push(push.cmd), pushes.push(push)),
    )
    await vi.waitFor(() => expect(pushes).toHaveLength(1))
    await control.push({ cmd: 'notify', kind: 'finished', sessionId: 's', title: 't', archived: false })
    await control.push({ cmd: 'garbage' })
    await control.push({ cmd: 'exiting', reason: 'idle' })
    await control.close()
    await vi.waitFor(() => expect(order).toEqual(['attention', 'notify', 'exiting', 'closed']))
    watch.close()
  })

  it('a watch without onPush does not subscribe', async () => {
    const pipe = pipeFor('nopush')
    const control = await startControl(pipe, { hello: () => hello, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }), attention: () => ({ cmd: 'attention', waiting: 1, working: 1, notify: false }) })
    if (!control.listening) throw new Error('the pipe was taken')
    const closed = vi.fn()
    const watch = openWatch(pipe, closed)
    await new Promise((resolve) => setTimeout(resolve, 150))
    await control.close()
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1))
    watch.close()
  })

  describe('supervisor', () => {
    const found: Helper = { hello, adopted: false }
    function supervised() {
      vi.useFakeTimers()
      const sinks: Array<{ close: () => void; push: (push: HelperPush) => void }> = []
      const ensure = vi.fn(async () => found)
      const onPush = vi.fn()
      const onDisconnect = vi.fn()
      const supervisor = superviseHelper({
        pipe: 'p',
        ensure,
        watch: (_pipe, onClose, onPushed) => (sinks.push({ close: onClose, push: onPushed! }), { close: vi.fn() }),
        onRestarted: vi.fn(),
        onGiveUp: vi.fn(),
        onPush,
        onDisconnect,
      })
      return { supervisor, ensure, onPush, onDisconnect, last: () => sinks.at(-1)! }
    }
    afterEach(() => vi.useRealTimers())

    it('passes every push on, and an exiting push means the close that follows is no crash: nothing restarts (AC 5)', async () => {
      const { ensure, onPush, onDisconnect, last } = supervised()
      last().push({ cmd: 'attention', waiting: 1, working: 1, notify: false })
      last().push({ cmd: 'exiting', reason: 'idle' })
      expect(onPush).toHaveBeenCalledTimes(2)
      last().close()
      await vi.advanceTimersByTimeAsync(5_000)
      expect(ensure).not.toHaveBeenCalled()
      expect(onDisconnect).toHaveBeenCalledTimes(1)
    })

    it('a close with no exiting is a crash: it is restarted and the numbers go off (AC 5)', async () => {
      const { ensure, onDisconnect, last } = supervised()
      last().close()
      expect(onDisconnect).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(500)
      expect(ensure).toHaveBeenCalledTimes(1)
    })

    it('a replaced or retried helper turns the numbers off until the next one speaks', async () => {
      const { supervisor, onDisconnect } = supervised()
      await supervisor.replace(async () => undefined)
      expect(onDisconnect).toHaveBeenCalledTimes(1)
      await supervisor.retry()
      expect(onDisconnect).toHaveBeenCalledTimes(2)
    })
  })
})
