import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { areaKeyDirection, currentPlatform, focusArea, moveToArea, useAreaKeys, type Area } from './areas'

afterEach(() => document.body.replaceChildren())

/** Three areas in a row, each one button; `nothing` has no target. */
function setup() {
  document.body.innerHTML = `<div id="a"><button id="a1">a</button></div><div id="b" tabindex="0">log</div><div id="c"><textarea id="c1"></textarea></div><button id="out">out</button>`
  const el = (id: string) => document.getElementById(id) as HTMLElement
  const areas: Area[] = [
    { id: 'header', target: () => el('a1') },
    { id: 'messages', target: () => el('b') },
    { id: 'box', target: () => el('c1') },
  ]
  return { areas, el }
}

describe('T16.02 moveToArea: next and previous wrap; empty or disabled areas skipped; outside every area starts at the first or last', () => {
  test('next and previous wrap around', () => {
    const { areas, el } = setup()
    el('c1').focus()
    expect(moveToArea(areas, 1)).toBe(true)
    expect(document.activeElement).toBe(el('a1'))
    expect(moveToArea(areas, -1)).toBe(true)
    expect(document.activeElement).toBe(el('c1'))
    el('b').focus()
    moveToArea(areas, -1)
    expect(document.activeElement).toBe(el('a1'))
  })

  test('an area with no target, a disabled target or a hidden one is skipped (negative: focus never lands on it)', () => {
    const { areas, el } = setup()
    ;(el('c1') as HTMLTextAreaElement).disabled = true
    el('a1').focus()
    moveToArea(areas, -1)
    expect(document.activeElement).toBe(el('b'))
    moveToArea(areas, 1)
    expect(document.activeElement).toBe(el('a1'))
    const none: Area[] = [{ id: 'gone', target: () => null }, ...areas.slice(1, 2)]
    el('b').focus()
    expect(moveToArea(none, 1)).toBe(true)
    expect(document.activeElement).toBe(el('b'))
    el('b').hidden = true
    expect(moveToArea(none, 1)).toBe(false)
  })

  test('from outside every area next goes to the first and previous to the last', () => {
    const { areas, el } = setup()
    el('out').focus()
    moveToArea(areas, 1)
    expect(document.activeElement).toBe(el('a1'))
    el('out').focus()
    moveToArea(areas, -1)
    expect(document.activeElement).toBe(el('c1'))
    ;(document.activeElement as HTMLElement).blur()
    moveToArea(areas, 1)
    expect(document.activeElement).toBe(el('a1'))
  })

  test('an area can name a wider region that counts as being inside it', () => {
    const { areas, el } = setup()
    const wide: Area[] = [{ id: 'header', target: () => el('a1'), within: () => el('a') }, areas[1]]
    document.body.insertAdjacentHTML('afterbegin', '<a id="link" href="#x">x</a>')
    el('a').prepend(document.getElementById('link')!)
    document.getElementById('link')!.focus()
    moveToArea(wide, 1)
    expect(document.activeElement).toBe(el('b'))
  })
})

describe('T16.02 moveToArea marks what it focused so the focus ring shows (QA16.02-04)', () => {
  test('the target carries data-area-focus while it holds focus, and loses it on blur; a mouse focus never gets it (negative)', async () => {
    const user = userEvent.setup()
    const { areas, el } = setup()
    el('c1').focus()
    moveToArea(areas, -1)
    expect(el('b')).toHaveFocus()
    expect(el('b')).toHaveAttribute('data-area-focus')
    el('out').focus()
    expect(el('b')).not.toHaveAttribute('data-area-focus')
    await user.click(el('b'))
    expect(el('b')).toHaveFocus()
    expect(el('b')).not.toHaveAttribute('data-area-focus')
  })
})

describe('T16.02 areaKeyDirection: Ctrl on Windows and Linux, Cmd on macOS, matched by physical key', () => {
  const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init)
  test('Ctrl+] is next and Ctrl+[ previous on win32 and linux; Cmd does nothing there', () => {
    expect(areaKeyDirection(key({ code: 'BracketRight', ctrlKey: true }), 'win32')).toBe(1)
    expect(areaKeyDirection(key({ code: 'BracketLeft', ctrlKey: true }), 'linux')).toBe(-1)
    expect(areaKeyDirection(key({ code: 'BracketRight', metaKey: true }), 'win32')).toBeUndefined()
  })
  test('Cmd on darwin; Ctrl ignored there (negative)', () => {
    expect(areaKeyDirection(key({ code: 'BracketRight', metaKey: true }), 'darwin')).toBe(1)
    expect(areaKeyDirection(key({ code: 'BracketLeft', metaKey: true }), 'darwin')).toBe(-1)
    expect(areaKeyDirection(key({ code: 'BracketRight', ctrlKey: true }), 'darwin')).toBeUndefined()
  })
  test('Shift, Alt or the wrong code never match; the key value does not matter (AltGr layouts)', () => {
    expect(areaKeyDirection(key({ code: 'BracketRight', ctrlKey: true, shiftKey: true }), 'win32')).toBeUndefined()
    expect(areaKeyDirection(key({ code: 'BracketRight', ctrlKey: true, altKey: true }), 'win32')).toBeUndefined()
    expect(areaKeyDirection(key({ code: 'KeyA', ctrlKey: true }), 'win32')).toBeUndefined()
    expect(areaKeyDirection(key({ code: 'BracketRight', key: '¨', ctrlKey: true }), 'win32')).toBe(1)
  })
})

describe('T16.02 currentPlatform', () => {
  afterEach(() => {
    delete (window as { cc?: unknown }).cc
    vi.unstubAllGlobals()
  })
  test('window.cc.platform wins; the browser falls back to navigator.platform', () => {
    ;(window as { cc?: unknown }).cc = { platform: 'darwin' }
    expect(currentPlatform()).toBe('darwin')
    delete (window as { cc?: unknown }).cc
    vi.stubGlobal('navigator', { platform: 'MacIntel' })
    expect(currentPlatform()).toBe('darwin')
    vi.stubGlobal('navigator', { platform: 'Win32' })
    expect(currentPlatform()).toBe('win32')
    vi.stubGlobal('navigator', { platform: 'Linux x86_64' })
    expect(currentPlatform()).toBe('linux')
  })
})

function Page({ areas, platform }: { areas: Area[]; platform?: string }) {
  useAreaKeys(areas, platform)
  return <textarea aria-label="box" />
}

describe('T16.02 useAreaKeys', () => {
  test('moves focus, inserts no character, and ignores IME composition and dialogs', async () => {
    const user = userEvent.setup()
    const { areas, el } = setup()
    const { container } = render(<Page areas={areas} platform="win32" />)
    const box = container.querySelector('textarea')!
    el('c1').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('a1'))
    expect(box.value).toBe('')

    el('c1').focus()
    fireEvent(el('c1'), { code: 'BracketRight', ctrlKey: true, isComposing: true })
    expect(document.activeElement).toBe(el('c1'))

    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-modal="true"><button id="d">ok</button></div>')
    el('d').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('d'))
    document.querySelector('[role=dialog]')!.setAttribute('role', 'alertdialog')
    await user.keyboard('{Control>}[[{/Control}')
    expect(document.activeElement).toBe(el('d'))
  })

  test('a non-modal dialog does not stop the keys, and the listener goes when the page does (negative)', async () => {
    const user = userEvent.setup()
    const { areas, el } = setup()
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog"><button id="d">ok</button></div>')
    const view = render(<Page areas={areas} platform="win32" />)
    el('b').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('c1'))
    view.unmount()
    el('b').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('b'))
  })
})

describe('T17.02 focusArea and the terminal', () => {
  test('focusArea moves like the keys do, and does nothing while a modal dialog is open (AC 11, negative)', () => {
    const { areas, el } = setup()
    el('b').focus()
    expect(focusArea(areas, 1)).toBe(true)
    expect(document.activeElement).toBe(el('c1'))
    document.body.insertAdjacentHTML('beforeend', '<div role="alertdialog" aria-modal="true"><button id="d">ok</button></div>')
    el('d').focus()
    expect(focusArea(areas, 1)).toBe(false)
    expect(document.activeElement).toBe(el('d'))
  })

  test('the page listener leaves a key pressed inside xterm to xterm, so one press moves focus once (negative: no double move)', async () => {
    const user = userEvent.setup()
    document.body.innerHTML = '<div id="a"><button id="a1">a</button></div><div class="xterm"><textarea id="t"></textarea></div>'
    const el = (id: string) => document.getElementById(id) as HTMLElement
    const areas: Area[] = [
      { id: 'header', target: () => el('a1') },
      { id: 'terminal', target: () => el('t') },
    ]
    render(<Page areas={areas} platform="win32" />)
    el('t').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('t'))
    el('a1').focus()
    await user.keyboard('{Control>}]{/Control}')
    expect(document.activeElement).toBe(el('t'))
  })
})

function fireEvent(target: HTMLElement, init: KeyboardEventInit) {
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
}
