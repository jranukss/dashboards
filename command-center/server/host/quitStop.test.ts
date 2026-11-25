import { describe, expect, it, vi } from 'vitest'
import { QUIT_STOP_POLL_INTERVAL_MS, QUIT_STOP_POLL_WINDOW_MS, waitUntilGone } from './quitStop.ts'

describe('T20.06 waitUntilGone', () => {
  it('uses Orca\'s values: every 100 ms for up to 6.5 s', () => {
    expect([QUIT_STOP_POLL_INTERVAL_MS, QUIT_STOP_POLL_WINDOW_MS]).toEqual([100, 6_500])
  })

  it('looks every 100 ms and returns as soon as everything is gone (AC 4)', async () => {
    vi.useFakeTimers()
    try {
      const alive = new Set([1, 2])
      setTimeout(() => alive.delete(1), 150)
      setTimeout(() => alive.delete(2), 420)
      const looks: number[] = []
      const done = waitUntilGone([{ pid: 1, startedAt: 10 }, { pid: 2, startedAt: 20 }], {
        alive: (pid) => (looks.push(Date.now()), alive.has(pid)),
        startTime: async (pid) => pid * 10,
      })
      let result: number[] | undefined
      void done.then((r) => (result = r))
      await vi.advanceTimersByTimeAsync(399)
      expect(result).toBeUndefined()
      await vi.advanceTimersByTimeAsync(101)
      expect(result).toEqual([])
      // Looked at roughly every 100 ms, never waited out the 6.5 s window.
      expect(Date.now() - looks[0]!).toBeLessThan(600)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads a start time once per pid, not on every look (it is slow on Windows)', async () => {
    vi.useFakeTimers()
    try {
      const startTime = vi.fn(async () => 5)
      let gone = false
      setTimeout(() => (gone = true), 450)
      const done = waitUntilGone([{ pid: 7, startedAt: 5 }], { alive: () => !gone, startTime })
      await vi.advanceTimersByTimeAsync(1_000)
      expect(await done).toEqual([])
      expect(startTime).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a live process whose start time cannot be read still counts as running (CR20.06-05)', async () => {
    vi.useFakeTimers()
    try {
      const done = waitUntilGone([{ pid: 9, startedAt: 1 }], { alive: () => true, startTime: async () => undefined })
      await vi.advanceTimersByTimeAsync(QUIT_STOP_POLL_WINDOW_MS + 100)
      expect(await done).toEqual([9])
    } finally {
      vi.useRealTimers()
    }
  })

  it('a process that stays is reported once the window has passed', async () => {
    vi.useFakeTimers()
    try {
      const done = waitUntilGone([{ pid: 9, startedAt: 1 }], { alive: () => true, startTime: async () => 1 })
      await vi.advanceTimersByTimeAsync(QUIT_STOP_POLL_WINDOW_MS + 100)
      expect(await done).toEqual([9])
    } finally {
      vi.useRealTimers()
    }
  })
})
