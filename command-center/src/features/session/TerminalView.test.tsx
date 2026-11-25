import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { connectTerminal, TerminalConnection, TerminalEnd } from '../../data/terminal.ts'
import type { CreateTerminal, TerminalHandle } from './terminalHandle.ts'
import type { TerminalTheme } from './terminalTheme.ts'
import { toastStore } from '../toasts/useToast.ts'
import { TerminalView } from './TerminalView.tsx'

class FakeTerm implements TerminalHandle {
  cols = 100
  rows = 30
  /** What happened, in order. */
  log: string[] = []
  written: string[] = []
  themes: TerminalTheme[] = []
  selected = ''
  key!: (event: KeyboardEvent) => boolean
  input!: (data: string) => void
  resize!: (size: { cols: number; rows: number }) => void
  select!: () => void
  focused = 0
  open() {
    this.log.push('open')
  }
  write(data: string) {
    this.written.push(data)
  }
  reset() {
    this.log.push('reset')
    this.written = []
  }
  focus() {
    this.log.push('focus')
    this.focused += 1
  }
  fit() {
    this.log.push('fit')
  }
  setTheme(theme: TerminalTheme) {
    this.themes.push(theme)
  }
  selection() {
    return this.selected
  }
  onKey(handler: (event: KeyboardEvent) => boolean) {
    this.key = handler
  }
  onInput(listener: (data: string) => void) {
    this.input = listener
  }
  onResize(listener: (size: { cols: number; rows: number }) => void) {
    this.resize = listener
  }
  onSelection(listener: () => void) {
    this.select = listener
  }
  dispose() {
    this.log.push('dispose')
  }
}

class FakeSocket implements TerminalConnection {
  opened: (number | undefined)[][] = []
  sent: string[] = []
  resized: number[][] = []
  closed = false
  listener?: (text: string) => void
  ender?: (end: TerminalEnd) => void
  open(cols?: number, rows?: number) {
    this.opened.push([cols, rows])
  }
  send(text: string) {
    this.sent.push(text)
  }
  resize(cols: number, rows: number) {
    this.resized.push([cols, rows])
  }
  onData(listener: (text: string) => void) {
    this.listener = listener
    return () => undefined
  }
  onExit(listener: (end: TerminalEnd) => void) {
    this.ender = listener
  }
  close() {
    this.closed = true
  }
}

let terms: FakeTerm[]
let sockets: FakeSocket[]
let fontsLoaded: Promise<unknown>
const createTerminal: CreateTerminal = async (theme) => {
  const term = new FakeTerm()
  term.themes.push(theme)
  terms.push(term)
  return term
}
const connect: typeof connectTerminal = () => {
  const socket = new FakeSocket()
  sockets.push(socket)
  return socket
}

function mount(props: Partial<Parameters<typeof TerminalView>[0]> = {}) {
  const onAreaKey = vi.fn()
  const view = render(<TerminalView sessionId="s-1" onAreaKey={onAreaKey} platform="win32" connect={connect} createTerminal={createTerminal} {...props} />)
  return { ...view, onAreaKey }
}
const ready = () => waitFor(() => expect(sockets).toHaveLength(1))
const press = (term: FakeTerm, init: KeyboardEventInit & { type?: string }) => {
  const event = new KeyboardEvent(init.type ?? 'keydown', { cancelable: true, ...init })
  return { taken: !term.key(event), event }
}

beforeEach(() => {
  terms = []
  sockets = []
  fontsLoaded = Promise.resolve([])
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: vi.fn(() => fontsLoaded) } })
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText: vi.fn(() => Promise.resolve()) } }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-theme')
  Reflect.deleteProperty(document, 'fonts')
  vi.useRealTimers()
})

describe('T17.02 attach order and the states', () => {
  test('the screen opens first, then the socket asks for its size, and the buffer arrives before the live output', async () => {
    mount()
    expect(screen.getByRole('status')).toHaveTextContent('Starting Claude…')
    await ready()
    expect(terms[0]!.log).toEqual(['open'])
    expect(sockets[0]!.opened).toEqual([[100, 30]])
    expect(sockets[0]!.resized).toEqual([[100, 30]])
    act(() => {
      sockets[0]!.listener!('buffered ')
      sockets[0]!.listener!('live')
    })
    expect(terms[0]!.written).toEqual(['buffered ', 'live'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  test('fonts are awaited before the terminal opens', async () => {
    let loaded!: () => void
    fontsLoaded = new Promise((resolve) => (loaded = () => resolve([])))
    mount()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(document.fonts.load).toHaveBeenCalledWith('13px "Geist Mono Variable"')
    expect(terms).toHaveLength(0)
    loaded()
    await ready()
    expect(terms[0]!.log).toEqual(['open'])
  })

  test('a font that fails to load does not keep the terminal from opening', async () => {
    fontsLoaded = Promise.reject(new Error('no font'))
    mount()
    await ready()
    expect(terms[0]!.log).toEqual(['open'])
  })

  test('typing goes to the socket, a resize goes to the socket, and a big paste is sent in pieces under the helper limit', async () => {
    mount()
    await ready()
    terms[0]!.input('hello\r')
    terms[0]!.resize({ cols: 120, rows: 40 })
    terms[0]!.input('x'.repeat(40_000))
    expect(sockets[0]!.sent.map((piece) => piece.length)).toEqual([6, 16_000, 16_000, 8_000])
    expect(sockets[0]!.resized.at(-1)).toEqual([120, 40])
  })

  test('the process exits: the exit code shows with Start again, which resets the screen and asks the helper to resume', async () => {
    mount()
    await ready()
    act(() => sockets[0]!.ender!({ kind: 'exit', code: 0 }))
    expect(screen.getByRole('status')).toHaveTextContent('Claude Code exited. Start again continues this conversation.')
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }))
    // Focus goes into the terminal before the button is removed (QA17.02-01).
    expect(terms[0]!.log).toEqual(['open', 'focus', 'reset'])
    expect(sockets).toHaveLength(2)
    expect(sockets[1]!.opened).toEqual([[100, 30]])
    expect(screen.getByRole('status')).toHaveTextContent('Starting Claude…')
  })

  test('once the process has exited or the open failed, Tab and Shift+Tab are left to the browser so they reach the button; while it runs they go to the process (QA17.02-02)', async () => {
    mount()
    await ready()
    const live = press(terms[0]!, { code: 'Tab', key: 'Tab' })
    expect(live.taken).toBe(false)
    act(() => sockets[0]!.ender!({ kind: 'exit', code: 0 }))
    for (const init of [{ code: 'Tab', key: 'Tab' }, { code: 'Tab', key: 'Tab', shiftKey: true }]) {
      const { taken, event } = press(terms[0]!, init)
      expect(taken, 'xterm does not encode it').toBe(true)
      expect(event.defaultPrevented, 'the browser still moves focus').toBe(false)
    }
    // Ctrl+Tab and other keys are not Tab: they follow the usual rules.
    expect(press(terms[0]!, { code: 'KeyA', key: 'a' }).taken).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }))
    expect(press(terms[0]!, { code: 'Tab', key: 'Tab' }).taken, 'running again').toBe(false)
    act(() => sockets[1]!.ender!({ kind: 'refused', reason: 'No folder' }))
    expect(press(terms[0]!, { code: 'Tab', key: 'Tab' }).taken, 'failed').toBe(true)
  })

  test('a refused open shows its reason with Try again (negative: no automatic retry)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true })
    mount()
    await ready()
    act(() => sockets[0]!.ender!({ kind: 'refused', reason: 'This session is already open in the chat' }))
    expect(screen.getByRole('alert')).toHaveTextContent('This session is already open in the chat')
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)))
    expect(sockets).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(sockets).toHaveLength(2)
    expect(terms[0]!.focused).toBe(1)
  })

  test('the helper goes away: reconnecting, then the screen resets and the buffer is replayed on the new socket, with back-off', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true })
    mount()
    await ready()
    act(() => sockets[0]!.listener!('before'))
    act(() => sockets[0]!.ender!({ kind: 'closed', reason: '' }))
    expect(screen.getByRole('status')).toHaveTextContent('Reconnecting to Claude…')
    expect(sockets).toHaveLength(1)
    await act(async () => void (await vi.advanceTimersByTimeAsync(500)))
    expect(sockets).toHaveLength(2)
    expect(terms[0]!.log).toEqual(['open', 'reset'])
    // The second attempt fails too: it waits twice as long.
    act(() => sockets[1]!.ender!({ kind: 'closed', reason: '' }))
    await act(async () => void (await vi.advanceTimersByTimeAsync(900)))
    expect(sockets).toHaveLength(2)
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)))
    expect(sockets).toHaveLength(3)
    act(() => sockets[2]!.listener!('replayed'))
    expect(screen.queryByRole('status')).toBeNull()
    expect(terms[0]!.written).toEqual(['replayed'])
  })

  test('after six failed attempts it gives up with Try again (negative: no endless retry)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true })
    mount()
    await ready()
    for (let attempt = 0; attempt < 6; attempt++) {
      act(() => sockets.at(-1)!.ender!({ kind: 'closed', reason: '' }))
      await act(async () => void (await vi.advanceTimersByTimeAsync(8_000)))
    }
    expect(sockets).toHaveLength(7)
    act(() => sockets.at(-1)!.ender!({ kind: 'closed', reason: '' }))
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't connect to the terminal.")
  })

  test('a frame the helper refused (a close with a reason) is a failure, not a reconnect', async () => {
    mount()
    await ready()
    act(() => sockets[0]!.ender!({ kind: 'closed', reason: 'Input is limited to 64 KB' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Input is limited to 64 KB')
  })

  test('closing the pane closes the socket and the screen, and a late close is not shown', async () => {
    const { unmount } = mount()
    await ready()
    unmount()
    expect(sockets[0]!.closed).toBe(true)
    expect(terms[0]!.log).toContain('dispose')
    expect(() => sockets[0]!.ender!({ kind: 'closed', reason: '' })).not.toThrow()
    expect(sockets).toHaveLength(1)
  })

  test('closing the pane before the screen is made leaves nothing behind', async () => {
    let loaded!: () => void
    fontsLoaded = new Promise((resolve) => (loaded = () => resolve([])))
    const { unmount } = mount()
    unmount()
    loaded()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(terms).toHaveLength(0)
    expect(sockets).toHaveLength(0)
  })
})

describe('T17.02 theme', () => {
  const light = { '--term-bg': '#ffffff', '--term-fg': '#111111', '--term-cursor': '#2a4fe0', '--term-selection': '#a9bfff', '--term-selection-fg': '#0e131b', '--term-red': '#c2331b', '--term-bright-red': '#a82c15' }
  const dark = { ...light, '--term-bg': '#0a0d12', '--term-fg': '#e9ecf1', '--term-red': '#ff8a75' }
  // jsdom does not pass custom properties down the tree, so the tokens go on the element the theme is read from.
  const paint = (tokens: Record<string, string>, theme: string) => {
    for (const [name, value] of Object.entries(tokens)) document.querySelector<HTMLElement>('.cc-xterm')!.style.setProperty(name, value)
    document.documentElement.dataset.theme = theme
  }

  test('the theme is read from the --term-* tokens when it opens and again on every data-theme change, without reopening', async () => {
    mount()
    paint(light, 'light')
    await ready()
    const first = terms[0]!.themes[0]!
    expect(first).toMatchObject({ background: '#ffffff', cursorAccent: '#ffffff', foreground: '#111111', cursor: '#2a4fe0', selectionBackground: '#a9bfff', selectionForeground: '#0e131b', red: '#c2331b', brightRed: '#a82c15' })
    paint(dark, 'dark')
    await waitFor(() => expect(terms[0]!.themes).toHaveLength(2))
    expect(terms[0]!.themes[1]).toMatchObject({ background: '#0a0d12', foreground: '#e9ecf1', red: '#ff8a75' })
    expect(terms).toHaveLength(1)
    expect(sockets).toHaveLength(1)
  })
})

describe('T17.02 keys', () => {
  const ctrl = { ctrlKey: true }

  test('Ctrl+] and Ctrl+[ are taken: the area keys move, nothing reaches the process (physical keys)', async () => {
    const { onAreaKey } = mount()
    await ready()
    const right = press(terms[0]!, { code: 'BracketRight', key: '}', ...ctrl })
    expect(right.taken).toBe(true)
    expect(right.event.defaultPrevented).toBe(true)
    const left = press(terms[0]!, { code: 'BracketLeft', key: '[', ...ctrl })
    expect(left.taken).toBe(true)
    expect(onAreaKey.mock.calls).toEqual([[1], [-1]])
    expect(sockets[0]!.sent).toEqual([])
  })

  test('Escape, Tab, Ctrl+C and Ctrl+K go to the process (negative: nothing else is taken)', async () => {
    const { onAreaKey } = mount()
    await ready()
    for (const init of [{ code: 'Escape' }, { code: 'Tab' }, { code: 'Tab', shiftKey: true }, { code: 'KeyC', ...ctrl }, { code: 'KeyK', ...ctrl }]) {
      const { taken, event } = press(terms[0]!, init)
      expect(taken, init.code).toBe(false)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(onAreaKey).not.toHaveBeenCalled()
  })

  test('Ctrl+Shift+] , Ctrl+Alt+[ and Cmd+] on Windows are not taken (negative: they go to the process as xterm encodes them)', async () => {
    const { onAreaKey } = mount()
    await ready()
    for (const init of [{ code: 'BracketRight', ...ctrl, shiftKey: true }, { code: 'BracketLeft', ...ctrl, altKey: true }, { code: 'BracketRight', metaKey: true }, { code: 'BracketRight' }]) {
      expect(press(terms[0]!, init).taken).toBe(false)
    }
    expect(onAreaKey).not.toHaveBeenCalled()
  })

  test('only a key down is taken, so the keypress of the same stroke is not handled twice', async () => {
    const { onAreaKey } = mount()
    await ready()
    expect(press(terms[0]!, { type: 'keypress', code: 'BracketRight', ...ctrl }).taken).toBe(false)
    expect(press(terms[0]!, { type: 'keyup', code: 'BracketRight', ...ctrl }).taken).toBe(false)
    expect(onAreaKey).not.toHaveBeenCalled()
  })

  test('on macOS Cmd+] and Cmd+[ are taken and Ctrl+] is not (it goes to the process as 0x1D)', async () => {
    const { onAreaKey } = mount({ platform: 'darwin' })
    await ready()
    expect(press(terms[0]!, { code: 'BracketRight', ...ctrl }).taken).toBe(false)
    expect(press(terms[0]!, { code: 'BracketRight', metaKey: true }).taken).toBe(true)
    expect(press(terms[0]!, { code: 'BracketLeft', metaKey: true }).taken).toBe(true)
    expect(onAreaKey.mock.calls).toEqual([[1], [-1]])
  })

  test('Ctrl+Shift+C copies the selection and Ctrl+Shift+V is refused to the process so the browser pastes', async () => {
    mount()
    await ready()
    terms[0]!.selected = 'chosen words'
    const copy = press(terms[0]!, { code: 'KeyC', ...ctrl, shiftKey: true })
    expect(copy.taken).toBe(true)
    expect(copy.event.defaultPrevented).toBe(true)
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('chosen words'))
    const paste = press(terms[0]!, { code: 'KeyV', ...ctrl, shiftKey: true })
    expect(paste.taken).toBe(true)
    expect(paste.event.defaultPrevented).toBe(false)
    expect(sockets[0]!.sent).toEqual([])
  })

  test('a refused clipboard write says so (CR17.02-03)', async () => {
    toastStore.reset()
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText: vi.fn(() => Promise.reject(new Error('denied'))) } }))
    mount()
    await ready()
    terms[0]!.selected = 'words'
    press(terms[0]!, { code: 'KeyC', ctrlKey: true, shiftKey: true })
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't copy the selection." }))
  })

  test('the Copy selection button is disabled until text is selected, then copies it and puts focus back in the terminal', async () => {
    mount()
    await ready()
    const button = screen.getByRole('button', { name: /Copy selection/ })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    terms[0]!.selected = 'picked'
    act(() => terms[0]!.select())
    expect(button).not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('picked')
    await waitFor(() => expect(terms[0]!.focused).toBe(1))
  })
})

describe('T17.02 words by platform', () => {
  test('Windows: the bar, the accessible name and the description say Control', async () => {
    const { container } = mount()
    await ready()
    expect(container.querySelector('.cc-term__leave')).toHaveTextContent('Ctrl+] or Ctrl+[ moves focus out of the terminal')
    const group = screen.getByRole('group', { name: 'Terminal input and output' })
    expect(group).toHaveAccessibleDescription('Press Control plus right bracket or Control plus left bracket to leave.')
    expect(screen.getByText(/Copy: select text, then Ctrl Shift C/)).toBeInTheDocument()
  })

  test('macOS: Cmd keys and the Command description (negative: no Control wording, no key text in the name)', async () => {
    const { container } = mount({ platform: 'darwin' })
    await ready()
    expect(container.querySelector('.cc-term__leave')).toHaveTextContent('Cmd+] or Cmd+[ moves focus out of the terminal')
    const group = screen.getByRole('group', { name: 'Terminal input and output' })
    expect(group).toHaveAccessibleDescription('Press Command plus right bracket or Command plus left bracket to leave.')
    expect(container.textContent).not.toMatch(/Control|Ctrl\+/)
    expect(screen.getByText('Copy: Cmd C · Paste: Cmd V')).toBeInTheDocument()
  })

  test('the bracket labels follow the keyboard layout', async () => {
    const labels: Record<string, string> = { BracketRight: '+', BracketLeft: '¨' }
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { keyboard: { getLayoutMap: () => Promise.resolve({ get: (code: string) => labels[code] }) } }))
    const { container } = mount()
    await waitFor(() => expect(container.querySelector('.cc-term__leave')).toHaveTextContent('Ctrl++ or Ctrl+¨ moves focus out of the terminal'))
    expect(screen.getByRole('group', { name: 'Terminal input and output' })).toHaveAccessibleDescription('Press Control plus right bracket or Control plus left bracket to leave.')
  })

})
