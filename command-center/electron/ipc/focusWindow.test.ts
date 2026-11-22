import { describe, expect, it, vi } from 'vitest'
import { FOCUS_WINDOW_CHANNEL, registerFocusWindow } from './focusWindow.ts'

const ORIGIN = 'http://127.0.0.1:5555'

function setup(options: { minimised?: boolean; hasWindow?: boolean; origin?: string } = {}) {
  let handler: ((event: unknown) => unknown) | undefined
  const ipc = { handle: vi.fn((_channel: string, fn: typeof handler) => (handler = fn)) }
  const win = { isMinimized: vi.fn(() => options.minimised ?? false), restore: vi.fn(), show: vi.fn(), focus: vi.fn() }
  registerFocusWindow({ ipc: ipc as never, window: () => (options.hasWindow === false ? undefined : (win as never)), origin: () => options.origin ?? ORIGIN })
  return { ipc, win, call: (url: string) => handler!({ senderFrame: { url } }) }
}

describe('T14.05 cc:focus-window', () => {
  it('restores a minimised window and focuses it, for a notification click (AC 4)', async () => {
    const { ipc, win, call } = setup({ minimised: true })
    expect(ipc.handle.mock.calls[0]![0]).toBe(FOCUS_WINDOW_CHANNEL)
    await call(`${ORIGIN}/tasks`)
    expect(win.restore).toHaveBeenCalledTimes(1)
    expect(win.show).toHaveBeenCalledTimes(1)
    expect(win.focus).toHaveBeenCalledTimes(1)
  })

  it('does not restore a window that is not minimised', async () => {
    const { win, call } = setup()
    await call(`${ORIGIN}/`)
    expect(win.restore).not.toHaveBeenCalled()
    expect(win.focus).toHaveBeenCalledTimes(1)
  })

  it('refuses another origin and does nothing when there is no window', async () => {
    const { win, call } = setup()
    await expect(Promise.resolve().then(() => call('http://127.0.0.1:9/'))).rejects.toThrow('refused')
    expect(win.focus).not.toHaveBeenCalled()
    await expect(Promise.resolve(setup({ hasWindow: false }).call(`${ORIGIN}/`))).resolves.toBeUndefined()
  })
})
