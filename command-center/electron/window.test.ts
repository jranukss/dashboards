import { describe, expect, it, vi } from 'vitest'
import { fileURLToPath } from 'node:url'
import { restrictPermissions, focusWindow, keepOnOrigin, windowOptions } from './window.ts'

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

describe('keepOnOrigin on the helper page (T20.16)', () => {
  const STARTUP_FILE = fileURLToPath('file:///C:/app/renderer/startup/index.html')
  const STARTUP_URL = 'file:///C:/app/renderer/startup/index.html?state=cant-start'

  function onStartup(shown = STARTUP_URL) {
    const openExternal = vi.fn()
    const fake = fakeContents()
    keepOnOrigin({ ...(fake.contents as object), getURL: () => shown } as never, () => '', openExternal, STARTUP_FILE)
    return { openExternal, ...fake }
  }

  it('on the startup page, navigation to another origin is refused and a web link opened', () => {
    const { openExternal, navigate, open } = onStartup()
    expect(navigate('will-navigate', 'http://127.0.0.1:1234/')).toHaveBeenCalled()
    expect(navigate('will-redirect', 'https://example.com/')).toHaveBeenCalled()
    expect(open('http://127.0.0.1:1234/')).toEqual({ action: 'deny' })
    expect(openExternal.mock.calls.map(([url]) => url)).toEqual(['http://127.0.0.1:1234/', 'https://example.com/', 'http://127.0.0.1:1234/'])
  })

  it('another file or a javascript: or data: URL is refused, nothing opened', () => {
    const { openExternal, navigate, open } = onStartup()
    for (const url of ['file:///C:/Windows/win.ini', 'file:///C:/app/renderer/startup/other.html', 'javascript:alert(1)', 'data:text/html,hi', 'not a url']) {
      expect(navigate('will-navigate', url)).toHaveBeenCalled()
      expect(open(url)).toEqual({ action: 'deny' })
    }
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('the startup file itself is allowed, with another query', () => {
    const { openExternal, navigate } = onStartup()
    expect(navigate('will-navigate', 'file:///C:/app/renderer/startup/index.html?state=keeps-stopping')).not.toHaveBeenCalled()
    expect(navigate('will-navigate', 'file:///C:/app/renderer/startup/index.html')).not.toHaveBeenCalled()
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('the helper origin is not reachable from the startup page, and off the startup page the origin rules hold', () => {
    const fromStartup = onStartup()
    expect(fromStartup.navigate('will-navigate', 'http://127.0.0.1:5555/projects')).toHaveBeenCalled()
    const openExternal = vi.fn()
    const fake = fakeContents()
    keepOnOrigin({ ...(fake.contents as object), getURL: () => `${ORIGIN}/projects` } as never, ORIGIN, openExternal, STARTUP_FILE)
    expect(fake.navigate('will-navigate', `${ORIGIN}/sessions`)).not.toHaveBeenCalled()
    expect(fake.navigate('will-navigate', STARTUP_URL)).toHaveBeenCalled()
    expect(fake.navigate('will-navigate', 'http://127.0.0.1:5556/')).toHaveBeenCalled()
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

describe('focusWindow', () => {
  it('restores a minimised window before showing it', () => {
    const win = { isMinimized: () => true, restore: vi.fn(), show: vi.fn(), focus: vi.fn() }
    focusWindow(win)
    expect(win.restore).toHaveBeenCalled()
    expect(win.focus).toHaveBeenCalled()
  })
})
