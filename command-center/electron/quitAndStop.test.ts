import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProbeError } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import type { QuitReport, Tracked } from '../server/host/quitStop.ts'
import { createQuitAndStop } from './quitAndStop.ts'
import type { QuitAndStopDeps } from './quitAndStop.ts'

const HELPER: Hello = { version: '1.0.0', protocol: 1, pid: 900, startedAt: 900_000, port: 5555 }
const CLAUDE: Tracked[] = [
  { pid: 11, startedAt: 11_000 },
  { pid: 22, startedAt: 22_000 },
]
const ABSENT = () => new ProbeError('absent', 'No helper is listening')

afterEach(() => vi.useRealTimers())

/** Everything main touches, faked. `alive` is the set of pids that run now; every start time is pid * 1000, which is what `CLAUDE` was recorded with. */
function setup(over: Partial<QuitAndStopDeps> = {}, alive = new Set([900, 11, 22])) {
  const events: string[] = []
  const release = vi.fn(() => void events.push('release'))
  const supervisor = {
    hold: vi.fn(() => (events.push('hold'), release)),
    stop: vi.fn(() => void events.push('supervisor.stop')),
  }
  const deps: QuitAndStopDeps = {
    helper: () => HELPER,
    pipe: 'pipe',
    dataDir: 'data',
    supervisor,
    quit: vi.fn(() => void events.push('quit')),
    tell: vi.fn((command) => void events.push(command)),
    showWindow: vi.fn(async () => void events.push('showWindow')),
    ask: vi.fn(async (): Promise<QuitReport> => {
      for (const pid of [900, 11, 22]) alive.delete(pid)
      events.push('ask')
      return { ok: true, survivors: [] }
    }),
    probe: vi.fn(async () => {
      throw ABSENT()
    }),
    kill: vi.fn(async (pid: number) => (alive.delete(pid), true)),
    startTime: async (pid) => pid * 1000,
    recorded: async () => CLAUDE,
    gone: { alive: (pid) => alive.has(pid) },
    ...over,
  }
  return { deps, events, supervisor, release, alive, quit: createQuitAndStop(deps) }
}

/** An `ask` that does not answer: it rejects after `ms`, like the real one. */
const silent = (_pipe: string, ms: number) => new Promise<QuitReport>((_, reject) => setTimeout(() => reject(new ProbeError('cannot-tell', 'The helper did not answer in time')), ms))

describe('T20.06 quitAndStop', () => {
  it('stop, wait, no ensureHelper, quit (AC 1)', async () => {
    const { quit, deps, events } = setup()
    await quit.quitAndStop()
    expect(deps.ask).toHaveBeenCalledWith('pipe', 6_500)
    expect(deps.kill).not.toHaveBeenCalled()
    // The watcher is held before the stop, and stopped (never released, so nothing restarts) before the app quits.
    expect(events).toEqual(['hold', 'ask', 'supervisor.stop', 'quit'])
    expect(deps.tell).not.toHaveBeenCalled()
  })

  it('waits while the pipe is still there, and quits once it is gone', async () => {
    vi.useFakeTimers()
    let looks = 0
    const { quit, deps } = setup({
      probe: vi.fn(async () => {
        if (++looks < 4) return HELPER
        throw ABSENT()
      }),
    })
    const done = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(1_000)
    await done
    expect(looks).toBe(4)
    expect(deps.quit).toHaveBeenCalledTimes(1)
    expect(deps.kill).not.toHaveBeenCalled()
  })

  it('no answer in 6.5 s kills the tree and quits when nothing survives (AC 4)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11, 22])
    // The helper's tree goes with its claude processes (taskkill /T).
    const kill = vi.fn(async () => (alive.clear(), true))
    const { quit, deps, events } = setup({ ask: vi.fn(silent), kill }, alive)
    const done = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(6_400)
    expect(kill).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    await done
    expect(kill).toHaveBeenCalledWith(900)
    expect(events.at(-1)).toBe('quit')
    expect(deps.tell).not.toHaveBeenCalled()
  })

  it('a helper pid that began after the helper was gone is another program and is not killed (negative)', async () => {
    vi.useFakeTimers()
    const { quit, deps } = setup({ ask: vi.fn(silent), recorded: async () => [], startTime: async () => 5_000_000 }, new Set([900]))
    const done = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await done
    expect(deps.kill).not.toHaveBeenCalled()
    expect(deps.quit).toHaveBeenCalledTimes(1)
  })

  it('after the kill it looks every 100 ms for 6.5 s and quits as soon as everything is gone (AC 4)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11, 22])
    const { quit, deps } = setup({ ask: vi.fn(silent), kill: vi.fn(async (pid: number) => (alive.delete(pid), true)) }, alive)
    const done = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(6_500)
    // The claude processes leave one second after the helper's tree was killed.
    setTimeout(() => (alive.delete(11), alive.delete(22)), 1_000)
    await vi.advanceTimersByTimeAsync(900)
    expect(deps.quit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    await done
    expect(deps.quit).toHaveBeenCalledTimes(1)
  })

  it('a survivor keeps the app open and sends quit-and-stop-failed within 14 s (AC 4a)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11, 22])
    const { quit, deps, events } = setup({ ask: vi.fn(async () => ({ ok: false, survivors: [22] })), kill: vi.fn(async (pid: number) => (alive.delete(pid), alive.delete(11), true)) }, alive)
    const start = Date.now()
    let settledAt: number | undefined
    const done = quit.quitAndStop().then(() => (settledAt = Date.now()))
    await vi.advanceTimersByTimeAsync(14_000)
    await done
    expect(settledAt! - start).toBeLessThanOrEqual(14_000)
    expect(deps.quit).not.toHaveBeenCalled()
    expect(events).toContain('quit-and-stop-failed')
    expect(events).not.toContain('supervisor.stop')
  })

  it('Stop and quit again after a failure tries again and quits when it works this time (AC 4a)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11, 22])
    const { quit, deps, supervisor } = setup({ ask: vi.fn(async () => ({ ok: false, survivors: [22] })), kill: vi.fn(async (pid: number) => (alive.delete(pid), alive.delete(11), true)) }, alive)
    const first = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await first
    expect(deps.tell).toHaveBeenCalledTimes(1)
    alive.delete(22)
    const second = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await second
    expect(deps.quit).toHaveBeenCalledTimes(1)
    // One hold for both attempts.
    expect(supervisor.hold).toHaveBeenCalledTimes(1)
  })

  it('crash watcher suppressed during the attempt and resumed after a failure, on Cancel (AC 4a)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11, 22])
    const { quit, supervisor, release } = setup({ ask: vi.fn(async () => ({ ok: false, survivors: [22] })), kill: vi.fn(async (pid: number) => (alive.delete(pid), true)) }, alive)
    const done = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await done
    expect(supervisor.hold).toHaveBeenCalledTimes(1)
    expect(release).not.toHaveBeenCalled()
    quit.cancel()
    expect(release).toHaveBeenCalledTimes(1)
    // A second Cancel is nothing.
    quit.cancel()
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('a retry still looks for the Claude process the first attempt left, though the helper cleared its record (CR20.06-02)', async () => {
    vi.useFakeTimers()
    const alive = new Set([900, 11])
    // The store lists the process only before the helper's own stop; the second attempt reads an empty list.
    const recorded = vi.fn<() => Promise<Tracked[]>>().mockResolvedValueOnce([{ pid: 11, startedAt: 11_000 }]).mockResolvedValue([])
    const { quit, deps } = setup({ recorded, ask: vi.fn(async () => ({ ok: false, survivors: [11] })), kill: vi.fn(async (pid: number) => (alive.delete(pid), true)) }, alive)
    const first = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await first
    expect(deps.tell).toHaveBeenCalledTimes(1)
    const second = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await second
    // Still alive: no quit, the dialog is told again.
    expect(deps.quit).not.toHaveBeenCalled()
    expect(deps.tell).toHaveBeenCalledTimes(2)
    alive.delete(11)
    const third = quit.quitAndStop()
    await vi.advanceTimersByTimeAsync(7_000)
    await third
    expect(deps.quit).toHaveBeenCalledTimes(1)
  })

  it('two requests at once are one attempt', async () => {
    const { quit, deps } = setup()
    await Promise.all([quit.quitAndStop(), quit.quitAndStop()])
    expect(deps.ask).toHaveBeenCalledTimes(1)
    expect(deps.quit).toHaveBeenCalledTimes(1)
  })
})

describe('T20.06 requestQuitAndStop', () => {
  it('always brings the window forward and asks for the confirm, and stops nothing yet (DQ-015, AC 7)', async () => {
    const { quit, events, deps } = setup()
    await quit.requestQuitAndStop()
    expect(events).toEqual(['showWindow', 'confirm-quit-and-stop'])
    expect(deps.ask).not.toHaveBeenCalled()
    expect(deps.quit).not.toHaveBeenCalled()
  })

  it('idle still asks: Cancel keeps everything, Stop and quit stops the helper and quits', async () => {
    const { quit, events, deps } = setup({ recorded: async () => [] })
    await quit.requestQuitAndStop()
    quit.cancel()
    expect(deps.ask).not.toHaveBeenCalled()
    expect(deps.quit).not.toHaveBeenCalled()
    await quit.quitAndStop()
    expect(events.at(-1)).toBe('quit')
    expect(deps.ask).toHaveBeenCalledTimes(1)
  })

  it('a request while an attempt runs joins it and opens no second confirm', async () => {
    const { quit, deps } = setup()
    const running = quit.quitAndStop()
    await quit.requestQuitAndStop()
    await running
    expect(deps.tell).not.toHaveBeenCalled()
  })
})
