import { describe, expect, it, vi } from 'vitest'
import { HELPER_CHANNELS } from '../shared/bridge.ts'
import { registerHelperIpc } from './helperIpc.ts'

type Handler = (event: { senderFrame: { url: string } | null }) => unknown

function setup(over: Partial<Parameters<typeof registerHelperIpc>[0]> = {}) {
  const handlers = new Map<string, Handler>()
  const ipc = { handle: vi.fn((channel: string, handler: Handler) => void handlers.set(channel, handler)) }
  const deps = {
    ipc,
    origin: () => 'http://127.0.0.1:5555',
    restart: vi.fn(async () => {}),
    update: vi.fn(() => ({ pending: true, sessions: 2 })),
    takeRestarted: vi.fn(() => ({ stopped: 2 })),
    quitAndStop: vi.fn(async () => {}),
    cancelQuitAndStop: vi.fn(),
    ...over,
  }
  registerHelperIpc(deps)
  const ours = { senderFrame: { url: 'http://127.0.0.1:5555/settings#machine' } }
  return { handlers, deps, ours, call: (channel: string, event: Parameters<Handler>[0] = ours) => handlers.get(channel)!(event) }
}

describe('registerHelperIpc (T20.03)', () => {
  it('answers the window: the update flag, the restart notice, and the restart itself', async () => {
    const { call, deps } = setup()
    expect(await call(HELPER_CHANNELS.update)).toEqual({ pending: true, sessions: 2 })
    expect(await call(HELPER_CHANNELS.restarted)).toEqual({ stopped: 2 })
    // A restart that worked replaces the page, so it only ever answers with a failure.
    expect(await call(HELPER_CHANNELS.restart)).toBeUndefined()
    expect(deps.restart).toHaveBeenCalledTimes(1)
  })

  it('T20.06 quit and stop and its cancel go to main for the app own page', async () => {
    const { call, deps } = setup()
    await call(HELPER_CHANNELS.quitAndStop)
    await call(HELPER_CHANNELS.cancelQuitAndStop)
    expect(deps.quitAndStop).toHaveBeenCalledTimes(1)
    expect(deps.cancelQuitAndStop).toHaveBeenCalledTimes(1)
  })

  it('a restart that fails answers with the reason', async () => {
    const { call } = setup({ restart: vi.fn().mockRejectedValue(new Error('the helper did not stop')) })
    expect(await call(HELPER_CHANNELS.restart)).toEqual({ ok: false, error: 'the helper did not stop' })
  })

  it('a restart asked while one is running joins it: the helper is restarted once (QAT20.03-01)', async () => {
    let finish!: () => void
    const { call, deps } = setup({ restart: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))) })
    const first = call(HELPER_CHANNELS.restart)
    const second = call(HELPER_CHANNELS.restart)
    finish()
    expect(await Promise.all([first, second])).toEqual([undefined, undefined])
    expect(deps.restart).toHaveBeenCalledTimes(1)
    // Once it is over, the next request restarts again.
    void call(HELPER_CHANNELS.restart)
    expect(deps.restart).toHaveBeenCalledTimes(2)
    finish()
  })

  it('refuses a caller that is not the app\'s own page: another origin, a frame with no url, a file (negative)', async () => {
    const { call, deps } = setup()
    for (const event of [{ senderFrame: { url: 'http://127.0.0.1:6666/' } }, { senderFrame: { url: 'https://example.com/' } }, { senderFrame: { url: 'file:///C:/x.html' } }, { senderFrame: null }]) {
      expect(() => call(HELPER_CHANNELS.restart, event)).toThrow('Not the app')
      expect(() => call(HELPER_CHANNELS.update, event)).toThrow('Not the app')
      expect(() => call(HELPER_CHANNELS.restarted, event)).toThrow('Not the app')
      expect(() => call(HELPER_CHANNELS.quitAndStop, event)).toThrow('Not the app')
      expect(() => call(HELPER_CHANNELS.cancelQuitAndStop, event)).toThrow('Not the app')
    }
    expect(deps.quitAndStop).not.toHaveBeenCalled()
    expect(deps.cancelQuitAndStop).not.toHaveBeenCalled()
    expect(deps.restart).not.toHaveBeenCalled()
    expect(deps.takeRestarted).not.toHaveBeenCalled()
  })
})
