import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_MS, idleMsFromEnv, watchIdle } from './idle.ts'

const minute = 60_000
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function watch(state: { clients: number; processes: number; held?: number }) {
  const onIdle = vi.fn()
  const stop = watchIdle({ idleMs: IDLE_MS, clients: () => state.clients, processes: () => state.processes, held: () => state.held ?? 0, onIdle })
  return { onIdle, stop }
}

describe('watchIdle', () => {
  it('exits after 10 minutes with no clients and no processes; a client or a process keeps it alive', async () => {
    const state = { clients: 0, processes: 0 }
    const { onIdle, stop } = watch(state)
    await vi.advanceTimersByTimeAsync(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
    stop()
  })

  it('a connected window keeps it alive, and the wait starts again when the window goes', async () => {
    const state = { clients: 1, processes: 0 }
    const { onIdle } = watch(state)
    await vi.advanceTimersByTimeAsync(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.clients = 0
    await vi.advanceTimersByTimeAsync(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('a live Claude process keeps it alive', async () => {
    const state = { clients: 0, processes: 1 }
    const { onIdle } = watch(state)
    await vi.advanceTimersByTimeAsync(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.processes = 0
    await vi.advanceTimersByTimeAsync(11 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('held messages keep the helper up; none lets it exit (T15.10 AC 17)', async () => {
    const state = { clients: 0, processes: 0, held: 1 }
    const { onIdle } = watch(state)
    await vi.advanceTimersByTimeAsync(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.held = 0
    await vi.advanceTimersByTimeAsync(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('a client that comes back before the end resets the wait', async () => {
    const state = { clients: 0, processes: 0 }
    const { onIdle } = watch(state)
    await vi.advanceTimersByTimeAsync(9 * minute)
    state.clients = 1
    await vi.advanceTimersByTimeAsync(2000)
    state.clients = 0
    await vi.advanceTimersByTimeAsync(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('stop() cancels the watch', async () => {
    const { onIdle, stop } = watch({ clients: 0, processes: 0 })
    stop()
    await vi.advanceTimersByTimeAsync(30 * minute)
    expect(onIdle).not.toHaveBeenCalled()
  })
})

describe('watchIdle with a slow count (T20.02)', () => {
  it('waits for the count of processes, never overlaps two checks, and a count that comes back late after stop() does nothing', async () => {
    let calls = 0
    let release = () => {}
    const onIdle = vi.fn()
    const stop = watchIdle({
      idleMs: IDLE_MS,
      clients: () => 0,
      held: () => 0,
      processes: () => {
        calls++
        return new Promise<number>((resolve) => (release = () => resolve(0)))
      },
      onIdle,
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toBe(1)
    stop()
    release()
    await vi.advanceTimersByTimeAsync(30 * minute)
    expect(onIdle).not.toHaveBeenCalled()
  })

  it('skips the count of processes while a window is connected', async () => {
    const processes = vi.fn(async () => 0)
    watchIdle({ idleMs: IDLE_MS, clients: () => 1, held: () => 0, processes, onIdle: vi.fn() })
    await vi.advanceTimersByTimeAsync(5000)
    expect(processes).not.toHaveBeenCalled()
  })

  it('exits once the late count says nothing runs', async () => {
    const onIdle = vi.fn()
    watchIdle({ idleMs: IDLE_MS, clients: () => 0, held: () => 0, processes: async () => 0, onIdle })
    await vi.advanceTimersByTimeAsync(11 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })
})

describe('idleMsFromEnv', () => {
  it('is ten minutes unless CC_HOST_IDLE_MS names a positive whole number', async () => {
    expect(idleMsFromEnv({})).toBe(10 * minute)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: '2000' })).toBe(2000)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: '0' })).toBe(10 * minute)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: 'soon' })).toBe(10 * minute)
  })
})
