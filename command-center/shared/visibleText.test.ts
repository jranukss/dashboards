import { expect, test } from 'vitest'
import { hasVisibleText } from './visibleText.ts'

test('T16.24 invisible-only strings are not visible text', () => {
  for (const text of ['', '   ', '\u200b\u200b', '\ufe0f', '\u0301', '\u2800', '\u3164', '\u2063', '\u001b[31m', '\u001b]0;title\u0007', ' \u200b\u0301 \ufe0f\u2800 ']) {
    expect(hasVisibleText(text), JSON.stringify(text)).toBe(false)
  }
})

test('T16.24 real text is visible', () => {
  for (const text of ['e\u0301', '\u{1f44d}\ufe0f', '  ok ', '\u65e5\u672c', '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', '\u200fabc\u200f', '\u001b[31mred\u001b[0m']) {
    expect(hasVisibleText(text), JSON.stringify(text)).toBe(true)
  }
})
