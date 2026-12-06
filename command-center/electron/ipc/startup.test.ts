import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { STARTUP_CHANNELS } from '../../shared/bridge.ts'
import { HelperError } from '../helper.ts'
import { isStartupPage, registerStartupIpc, startupState } from './startup.ts'

type Handler = (event: { senderFrame: { url: string } | null }) => unknown

const page = path.resolve('C:/Users/Me/AppData/Local/Command Center/resources/app/out/renderer/electron/startup/index.html')
const pageUrl = pathToFileURL(page).href
const info = { reason: 'it exited with code 1', logPath: 'C:/Users/Ñandú/Command Center/logs/host.log' }

function setup(retry: () => Promise<void> = () => Promise.resolve()) {
  const handlers = new Map<string, Handler>()
  const copy = vi.fn()
  const retryFn = vi.fn(retry)
  registerStartupIpc({ ipc: { handle: (channel, handler) => void handlers.set(channel, handler as unknown as Handler) }, page, info: () => info, retry: retryFn, copy })
  const call = (channel: string, url: string | null = `${pageUrl}?state=cant-start`) => handlers.get(channel)!({ senderFrame: url === null ? null : { url } })
  return { call, copy, retry: retryFn }
}

describe('startup ipc', () => {
  it('T20.05 sender check refuses other frames (AC 6, negative)', async () => {
    const { call, copy, retry } = setup()
    for (const channel of Object.values(STARTUP_CHANNELS)) {
      for (const url of ['http://127.0.0.1:5555/', 'http://127.0.0.1:5555/electron/startup/index.html', pathToFileURL(path.join(path.dirname(page), 'other.html')).href, 'file://evil.example/C:/x/index.html', 'about:blank', 'nonsense', null]) {
        expect(() => call(channel, url), `${channel} from ${url}`).toThrow('Not the startup page')
      }
    }
    expect(retry).not.toHaveBeenCalled()
    expect(copy).not.toHaveBeenCalled()
  })

  it('T20.05 answers the startup page whatever its query or hash, and tells it its info', async () => {
    const { call } = setup()
    for (const url of [pageUrl, `${pageUrl}?state=cant-tell`, `${pageUrl}?state=keeps-stopping#x`]) expect(await call(STARTUP_CHANNELS.info, url)).toEqual(info)
  })

  it('T20.05 retry success answers ok; failure returns the new reason and its state (AC 2, AC 3)', async () => {
    const ok = setup()
    expect(await ok.call(STARTUP_CHANNELS.retry)).toEqual({ ok: true })

    const failed = setup(() => Promise.reject(new HelperError('start-failed', 'it exited with code 1')))
    expect(await failed.call(STARTUP_CHANNELS.retry)).toEqual({ ok: false, state: 'cant-start', reason: 'it exited with code 1' })

    const unsure = setup(() => Promise.reject(new HelperError('cannot-tell', 'access denied')))
    expect(await unsure.call(STARTUP_CHANNELS.retry)).toEqual({ ok: false, state: 'cant-tell', reason: 'access denied' })

    const other = setup(() => Promise.reject(new Error('boom')))
    expect(await other.call(STARTUP_CHANNELS.retry)).toEqual({ ok: false, state: 'cant-start', reason: 'boom' })
  })

  it('T20.05 a second Try again while one runs joins it: one attempt (negative)', async () => {
    let finish = () => {}
    let attempts = 0
    const { call, retry } = setup(() => (attempts++ === 0 ? new Promise<void>((resolve) => (finish = resolve)) : Promise.resolve()))
    const first = call(STARTUP_CHANNELS.retry) as Promise<unknown>
    const second = call(STARTUP_CHANNELS.retry) as Promise<unknown>
    finish()
    expect(await Promise.all([first, second])).toEqual([{ ok: true }, { ok: true }])
    expect(retry).toHaveBeenCalledTimes(1)
    await call(STARTUP_CHANNELS.retry)
    expect(retry).toHaveBeenCalledTimes(2)
  })

  it('T20.05 copyLogPath writes the log path to the clipboard, spaces and non-ASCII included (AC 5)', async () => {
    const { call, copy } = setup()
    expect(await call(STARTUP_CHANNELS.copyLogPath)).toEqual({ ok: true })
    expect(copy).toHaveBeenCalledExactlyOnceWith(info.logPath)
  })

  it('T20.05 maps what main knows to the page state', () => {
    expect(startupState('start-failed')).toBe('cant-start')
    expect(startupState('cannot-tell')).toBe('cant-tell')
    expect(startupState('keeps-stopping')).toBe('keeps-stopping')
  })

  it('T20.05 isStartupPage compares the file, not the text of the URL', () => {
    expect(isStartupPage(pageUrl, page)).toBe(true)
    expect(isStartupPage(pageUrl.replace('/out/', '/OUT/'), page)).toBe(process.platform === 'win32')
    expect(isStartupPage(`${pageUrl}/..%2f..%2fother`, page)).toBe(false)
  })
})
