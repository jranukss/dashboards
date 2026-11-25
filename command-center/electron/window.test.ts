import { describe, expect, it, vi } from 'vitest'
import { restrictPermissions, focusWindow, keepOnOrigin, noticePage, windowOptions } from './window.ts'

const ORIGIN = 'http://127.0.0.1:5555'

function fakeContents() {
  const handlers = new Map<string, (event: { preventDefault(): void }, url: string) => void>()
  let openHandler: ((details: { url: string }) => { action: string }) | undefined
  const contents = {
    on: (name: string, handler: (event: { preventDefault(): void }, url: string) => void) => handlers.set(name, handler),
    setWindowOpenHandler: (handler: typeof openHandler) => (openHandler = handler),
  }
  const navigate = (name: string, url: string) => {
    const event = { preventDefault: vi.fn() }
    handlers.get(name)?.(event, url)
    return event.preventDefault
  }
  return { contents: contents as never, navigate, open: (url: string) => openHandler?.({ url }) }
}

describe('keepOnOrigin', () => {
  it('navigation off our origin is refused and http links go to openExternal', () => {
    const openExternal = vi.fn()
    const { contents, navigate, open } = fakeContents()
    keepOnOrigin(contents, ORIGIN, openExternal)

    expect(navigate('will-navigate', 'https://example.com/page')).toHaveBeenCalled()
    expect(openExternal).toHaveBeenCalledWith('https://example.com/page')

    expect(navigate('will-navigate', `${ORIGIN}/projects/p-1`)).not.toHaveBeenCalled()
    expect(openExternal).toHaveBeenCalledTimes(1)

    expect(open('http://example.com/')).toEqual({ action: 'deny' })
    expect(openExternal).toHaveBeenLastCalledWith('http://example.com/')
  })

  it('refuses other schemes and other origins, and opens only http(s) links', () => {
    const openExternal = vi.fn()
    const { contents, navigate, open } = fakeContents()
    keepOnOrigin(contents, ORIGIN, openExternal)
    for (const url of ['file:///C:/Windows/win.ini', 'javascript:alert(1)', 'http://127.0.0.1:5556/', 'http://localhost:5555/', 'not a url']) {
      expect(navigate('will-navigate', url)).toHaveBeenCalled()
      expect(open(url)).toEqual({ action: 'deny' })
    }
    expect(navigate('will-redirect', 'https://evil.example/')).toHaveBeenCalled()
    expect(openExternal.mock.calls.map(([url]) => url)).toEqual(['http://127.0.0.1:5556/', 'http://127.0.0.1:5556/', 'http://localhost:5555/', 'http://localhost:5555/', 'https://evil.example/'])
  })
})

describe('window options and permissions', () => {
  it('has no Node in the page and a minimum width of 360', () => {
    const options = windowOptions('C:/out/preload/preload.cjs', '1.0.0')
    expect(options).toMatchObject({ width: 1440, height: 900, minWidth: 360, title: 'Command Center' })
    expect(options.webPreferences).toMatchObject({ contextIsolation: true, sandbox: true, nodeIntegration: false, preload: 'C:/out/preload/preload.cjs' })
  })

  it('T14.08 win32 hides the menu bar and darwin keeps its own', () => {
    expect(windowOptions('p', '1.0.0', 'win32').autoHideMenuBar).toBe(true)
    expect(windowOptions('p', '1.0.0', 'darwin').autoHideMenuBar).toBe(false)
  })

  it('allows only notifications and clipboard writes (T17.02)', () => {
    let handler: ((contents: unknown, permission: string, callback: (ok: boolean) => void) => void) | undefined
    restrictPermissions({ setPermissionRequestHandler: (h: typeof handler) => (handler = h) } as never)
    const answer = (permission: string) => {
      const callback = vi.fn()
      handler?.({}, permission, callback)
      return callback.mock.calls[0][0]
    }
    expect(answer('notifications')).toBe(true)
    expect(answer('clipboard-sanitized-write')).toBe(true)
    for (const permission of ['media', 'geolocation', 'clipboard-read', 'openExternal']) expect(answer(permission)).toBe(false)
  })
})

describe('keepOnOrigin follows a new helper (T20.02)', () => {
  it('judges navigation by the origin it is given now', () => {
    const handlers: Record<string, (event: { preventDefault: () => void }, url: string) => void> = {}
    let origin = 'http://127.0.0.1:5555'
    keepOnOrigin({ on: ((name: string, handler: never) => (handlers[name] = handler)) as never, setWindowOpenHandler: vi.fn() }, () => origin, vi.fn())
    const refused = (url: string) => {
      const event = { preventDefault: vi.fn() }
      handlers['will-navigate'](event, url)
      return event.preventDefault.mock.calls.length > 0
    }
    expect(refused('http://127.0.0.1:5555/projects')).toBe(false)
    expect(refused('http://127.0.0.1:6666/projects')).toBe(true)
    origin = 'http://127.0.0.1:6666'
    expect(refused('http://127.0.0.1:6666/projects')).toBe(false)
    expect(refused('http://127.0.0.1:5555/projects')).toBe(true)
  })
})

describe('focusWindow and noticePage', () => {
  it('restores a minimised window before showing it', () => {
    const win = { isMinimized: () => true, restore: vi.fn(), show: vi.fn(), focus: vi.fn() }
    focusWindow(win)
    expect(win.restore).toHaveBeenCalled()
    expect(win.focus).toHaveBeenCalled()
  })

  it('C-HLP-12 says the helper could not start, with the reason and the log path, escaped', () => {
    const html = noticePage('start-failed', 'it said <b>no</b> & left.', 'C:/data/logs/host.log')
    expect(html).toContain('<h1 style="font-size:1.25rem">Command Center couldn’t start its background helper</h1>')
    expect(html).toContain('<p>it said &lt;b&gt;no&lt;/b&gt; &amp; left. Details are in C:/data/logs/host.log.</p>')
    expect(html).not.toContain('<b>')
  })

  it('C-HLP-14 says the helper cannot be reached and that no second one was started', () => {
    const html = noticePage('cannot-tell', 'The helper did not answer in time', 'C:/data/logs/host.log')
    expect(html).toContain('Command Center can’t reach its background helper')
    expect(html).toContain('<p>The helper did not answer in time. Command Center didn’t start a second one, so nothing runs twice. Details are in C:/data/logs/host.log.</p>')
  })

  it('T20.02 C-HLP-13 says the helper keeps stopping, with the log path', () => {
    const html = noticePage('keeps-stopping', 'It stopped 3 times in a minute, so Command Center stopped restarting it.', 'C:/data/logs/host.log')
    expect(html).toContain('<h1 style="font-size:1.25rem">The background helper keeps stopping</h1>')
    expect(html).toContain('<p>It stopped 3 times in a minute, so Command Center stopped restarting it. Details are in C:/data/logs/host.log.</p>')
  })
})
