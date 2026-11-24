import { describe, expect, test } from 'vitest'
import { terminalKey } from './terminalKeys.ts'

const key = (init: KeyboardEventInit, type = 'keydown') => new KeyboardEvent(type, init)

describe('T17.02 terminalKey: what the terminal takes before xterm encodes it', () => {
  test('the area keys by physical key, Ctrl on Windows and Linux, Cmd on macOS', () => {
    expect(terminalKey(key({ code: 'BracketRight', ctrlKey: true }), 'win32')).toEqual({ kind: 'area', direction: 1 })
    expect(terminalKey(key({ code: 'BracketLeft', ctrlKey: true }), 'linux')).toEqual({ kind: 'area', direction: -1 })
    expect(terminalKey(key({ code: 'BracketLeft', metaKey: true }), 'darwin')).toEqual({ kind: 'area', direction: -1 })
    expect(terminalKey(key({ code: 'BracketRight', ctrlKey: true }), 'darwin')).toBeUndefined()
  })

  test("Ctrl+Shift+C and Ctrl+Shift+V on Windows and Linux; neither on macOS, where Ctrl+Shift+C is Claude Code's (negative)", () => {
    expect(terminalKey(key({ code: 'KeyC', ctrlKey: true, shiftKey: true }), 'win32')).toEqual({ kind: 'copy' })
    expect(terminalKey(key({ code: 'KeyV', ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ kind: 'paste' })
    expect(terminalKey(key({ code: 'KeyC', ctrlKey: true, shiftKey: true }), 'darwin')).toBeUndefined()
  })

  test("Ctrl+C alone, Ctrl+Alt+Shift+C, Escape, Tab and a keypress are Claude's (negative)", () => {
    for (const init of [{ code: 'KeyC', ctrlKey: true }, { code: 'KeyC', ctrlKey: true, shiftKey: true, altKey: true }, { code: 'Escape' }, { code: 'Tab' }]) {
      expect(terminalKey(key(init), 'win32')).toBeUndefined()
    }
    expect(terminalKey(key({ code: 'BracketRight', ctrlKey: true }, 'keypress'), 'win32')).toBeUndefined()
  })

  test('nothing is taken while an IME composes', () => {
    expect(terminalKey({ ...key({ code: 'BracketRight', ctrlKey: true }), isComposing: true }, 'win32')).toBeUndefined()
  })
})
