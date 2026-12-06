import { describe, expect, it, vi } from 'vitest'
import { superviseHelper } from './helper.ts'
import type { Helper, Watch } from './helper.ts'
import { createOpenWindow, createRouteMemory, shouldQuitWhenAllWindowsClosed } from './windowLifecycle.ts'

const helperAt = (port: number): Helper => ({ hello: { port } as Helper['hello'], adopted: false })

describe('T20.08 window lifecycle', () => {
  it('window-all-closed quits on win32 and linux, not on darwin (AC 2, AC 3, AC 10)', () => {
    expect(shouldQuitWhenAllWindowsClosed('win32')).toBe(true)
    expect(shouldQuitWhenAllWindowsClosed('linux')).toBe(true)
    expect(shouldQuitWhenAllWindowsClosed('darwin')).toBe(false)
  })

  describe('open window', () => {
    const setup = () => {
      const steps: string[] = []
      const window = { id: 'w1' }
      const state: { window?: typeof window } = { window }
      const deps = {
        existing: () => state.window,
        focus: vi.fn((w: typeof window) => steps.push(`focus ${w.id}`)),
        ensure: vi.fn(async () => {
          steps.push('ensure')
          return helperAt(6666)
        }),
        create: vi.fn(async (helper: Helper, route: string) => {
          steps.push(`create ${helper.hello.port}${route}`)
          return { id: 'w2' }
        }),
        route: () => '/projects/p1?tab=sessions#top',
      }
      return { steps, state, deps, open: createOpenWindow(deps) }
    }

    it('a window that exists is brought forward, and nothing else starts (AC 4)', async () => {
      const { steps, deps, open } = setup()
      await open()
      expect(steps).toEqual(['focus w1'])
      expect(deps.ensure).not.toHaveBeenCalled()
      expect(deps.create).not.toHaveBeenCalled()
    })

    it('darwin openWindow ensures the helper before creating the window and restores the last route (AC 5)', async () => {
      const { steps, state, open } = setup()
      state.window = undefined
      await open()
      expect(steps).toEqual(['ensure', 'create 6666/projects/p1?tab=sessions#top', 'focus w2'])
    })

    it('two Opens at once make one window (negative)', async () => {
      const { state, deps, open } = setup()
      state.window = undefined
      await Promise.all([open(), open()])
      expect(deps.ensure).toHaveBeenCalledTimes(1)
      expect(deps.create).toHaveBeenCalledTimes(1)
    })

    it('a helper that cannot be had rejects, makes no window, and the next Open tries again (negative)', async () => {
      const { state, deps, open } = setup()
      state.window = undefined
      deps.ensure.mockRejectedValueOnce(new Error('it did not start'))
      await expect(open()).rejects.toThrow('it did not start')
      expect(deps.create).not.toHaveBeenCalled()
      await open()
      expect(deps.create).toHaveBeenCalledTimes(1)
    })
  })

  describe('the last route', () => {
    const watched = () => {
      const handlers = new Map<string, (event: unknown, url: string) => void>()
      const memory = createRouteMemory()
      memory.watch({ on: ((name: string, handler: (event: unknown, url: string) => void) => handlers.set(name, handler)) as never })
      return { memory, go: (event: string, url: string) => handlers.get(event)!({}, url) }
    }

    it('is Home until a page is shown, then follows in-page and full navigations', () => {
      const { memory, go } = watched()
      expect(memory.get()).toBe('/')
      go('did-navigate-in-page', 'http://127.0.0.1:5555/projects/p1?tab=sessions#top')
      expect(memory.get()).toBe('/projects/p1?tab=sessions#top')
      go('did-navigate', 'http://127.0.0.1:6666/settings')
      expect(memory.get()).toBe('/settings')
    })

    it('does not keep the helper pages (files) or a value that is not a URL (negative)', () => {
      const { memory, go } = watched()
      go('did-navigate-in-page', 'http://127.0.0.1:5555/settings')
      go('did-navigate', 'file:///C:/app/renderer/electron/startup/index.html?state=cant-start')
      go('did-navigate', 'nonsense')
      expect(memory.get()).toBe('/settings')
    })
  })

  it('darwin crash with no window restarts the helper within 3 s, and Open then shows the new helper (AC 8)', async () => {
    vi.useFakeTimers()
    try {
      let onClose = () => undefined as void
      const ensure = vi.fn(async () => helperAt(ensure.mock.calls.length === 1 ? 7777 : 5555))
      const restarted: Helper[] = []
      let live: Helper = helperAt(5555)
      superviseHelper({
        pipe: 'p',
        ensure,
        watch: (_pipe, close) => {
          onClose = close
          return { close: () => undefined } satisfies Watch
        },
        onRestarted: (helper) => restarted.push((live = helper)),
        onGiveUp: () => undefined,
      })
      // The window is closed (macOS keeps the app running): the helper dies.
      onClose()
      await vi.advanceTimersByTimeAsync(3_000)
      expect(ensure).toHaveBeenCalledTimes(1)
      expect(restarted.map((helper) => helper.hello.port)).toEqual([7777])

      const create = vi.fn(async (helper: Helper) => ({ origin: helper.hello.port }))
      const open = createOpenWindow({ existing: () => undefined, focus: () => undefined, ensure: async () => live, create, route: () => '/' })
      await open()
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ hello: { port: 7777 } }), '/')
    } finally {
      vi.useRealTimers()
    }
  })
})
