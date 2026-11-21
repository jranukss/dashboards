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
  it('exits after 10 minutes with no clients and no processes; a client or a process keeps it alive', () => {
    const state = { clients: 0, processes: 0 }
    const { onIdle, stop } = watch(state)
    vi.advanceTimersByTime(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(30 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
    stop()
  })

  it('a connected window keeps it alive, and the wait starts again when the window goes', () => {
    const state = { clients: 1, processes: 0 }
    const { onIdle } = watch(state)
    vi.advanceTimersByTime(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.clients = 0
    vi.advanceTimersByTime(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('a live Claude process keeps it alive', () => {
    const state = { clients: 0, processes: 1 }
    const { onIdle } = watch(state)
    vi.advanceTimersByTime(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.processes = 0
    vi.advanceTimersByTime(11 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('held messages keep the helper up; none lets it exit (T15.10 AC 17)', () => {
    const state = { clients: 0, processes: 0, held: 1 }
    const { onIdle } = watch(state)
    vi.advanceTimersByTime(60 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    state.held = 0
    vi.advanceTimersByTime(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(minute + 1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('a client that comes back before the end resets the wait', () => {
    const state = { clients: 0, processes: 0 }
    const { onIdle } = watch(state)
    vi.advanceTimersByTime(9 * minute)
    state.clients = 1
    vi.advanceTimersByTime(2000)
    state.clients = 0
    vi.advanceTimersByTime(9 * minute)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2 * minute)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('stop() cancels the watch', () => {
    const { onIdle, stop } = watch({ clients: 0, processes: 0 })
    stop()
    vi.advanceTimersByTime(30 * minute)
    expect(onIdle).not.toHaveBeenCalled()
  })
})

describe('idleMsFromEnv', () => {
  it('is ten minutes unless CC_HOST_IDLE_MS names a positive whole number', () => {
    expect(idleMsFromEnv({})).toBe(10 * minute)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: '2000' })).toBe(2000)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: '0' })).toBe(10 * minute)
    expect(idleMsFromEnv({ CC_HOST_IDLE_MS: 'soon' })).toBe(10 * minute)
  })
})
