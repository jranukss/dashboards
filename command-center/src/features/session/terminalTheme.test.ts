import { afterEach, describe, expect, test } from 'vitest'
import { readTheme, watchTheme } from './terminalTheme.ts'

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
  document.body.replaceChildren()
})

const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
const tick = () => new Promise((resolve) => setTimeout(resolve))

describe('T17.02 readTheme follows the design-spec map', () => {
  test('every xterm colour comes from its --term-* token (background and cursorAccent from term-bg)', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const tokens: Record<string, string> = { bg: '#010101', fg: '#020202', cursor: '#030303', selection: '#040404', 'selection-fg': '#050505' }
    ANSI.forEach((name, i) => {
      tokens[name] = `#1000${i}0`
      tokens[`bright-${name}`] = `#2000${i}0`
    })
    for (const [name, value] of Object.entries(tokens)) element.style.setProperty(`--term-${name}`, ` ${value} `)
    const theme = readTheme(element)
    expect(theme).toMatchObject({ background: '#010101', cursorAccent: '#010101', foreground: '#020202', cursor: '#030303', selectionBackground: '#040404', selectionForeground: '#050505' })
    expect(theme.black).toBe('#100000')
    expect(theme.magenta).toBe('#100050')
    expect(theme.brightBlack).toBe('#200000')
    expect(theme.brightWhite).toBe('#200070')
    expect(Object.keys(theme)).toHaveLength(22)
  })
})

describe('T17.02 watchTheme', () => {
  test('calls back on a data-theme change on <html>, and stops when told to (negative: other attributes and later changes are not heard)', async () => {
    let heard = 0
    const stop = watchTheme(() => (heard += 1))
    document.documentElement.dataset.theme = 'dark'
    await tick()
    expect(heard).toBe(1)
    document.documentElement.setAttribute('lang', 'en')
    await tick()
    expect(heard).toBe(1)
    stop()
    document.documentElement.dataset.theme = 'light'
    await tick()
    expect(heard).toBe(1)
    document.documentElement.removeAttribute('lang')
  })
})
