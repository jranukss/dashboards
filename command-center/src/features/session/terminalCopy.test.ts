import { describe, expect, test } from 'vitest'
import { layoutBrackets, terminalWords } from './terminalCopy.ts'

describe('T17.02 terminalWords: C-TERM-1 and C-TERM-5 by platform', () => {
  test('Windows and Linux say Ctrl and Control', () => {
    for (const platform of ['win32', 'linux']) {
      const words = terminalWords(platform)
      expect(words.leaveKey).toBe('Ctrl+] or Ctrl+[')
      expect(words.keysDescription).toBe('Press Control plus right bracket or Control plus left bracket to leave.')
    }
  })

  test('macOS says Cmd and Command (negative: no Control)', () => {
    const words = terminalWords('darwin')
    expect(words.leaveKey).toBe('Cmd+] or Cmd+[')
    expect(words.keysDescription).toBe('Press Command plus right bracket or Command plus left bracket to leave.')
    expect(Object.values(words).join(' ')).not.toMatch(/Control|Ctrl/)
  })

  test('the bracket labels change the bar and never the spelled description', () => {
    const words = terminalWords('win32', { right: 'ç', left: '¨' })
    expect(words.leaveKey).toBe('Ctrl+ç or Ctrl+¨')
    expect(words.keysDescription).toContain('right bracket')
  })
})

describe('T17.02 layoutBrackets', () => {
  const layout = (labels: Record<string, string>) => ({ keyboard: { getLayoutMap: () => Promise.resolve({ get: (code: string) => labels[code] }) } })

  test('reads the labels the layout prints on the two keys', async () => {
    expect(await layoutBrackets(layout({ BracketRight: '+', BracketLeft: '´' }))).toEqual({ right: '+', left: '´' })
  })

  test('falls back to ] and [ with no keyboard API, when it refuses, or when a label is empty or longer than one character (negative)', async () => {
    const fallback = { right: ']', left: '[' }
    expect(await layoutBrackets({})).toEqual(fallback)
    expect(await layoutBrackets({ keyboard: { getLayoutMap: () => Promise.reject(new Error('blocked')) } })).toEqual(fallback)
    expect(await layoutBrackets(layout({ BracketRight: '', BracketLeft: 'Dead' }))).toEqual(fallback)
    expect(await layoutBrackets(layout({ BracketRight: ' ' }))).toEqual(fallback)
  })
})
