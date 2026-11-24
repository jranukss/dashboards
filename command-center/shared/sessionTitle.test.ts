import { describe, expect, test } from 'vitest'
import { sessionTitle } from './sessionTitle.ts'

describe('sessionTitle (product/v2/sessions.md rule 29)', () => {
  test('a short first line is the title as typed', () => {
    expect(sessionTitle('What does this folder do?')).toBe('What does this folder do?')
  })

  test('only the first line counts, and blank lines before it are skipped', () => {
    expect(sessionTitle('\n  \n  Look at the tests\nthen fix the flaky one')).toBe('Look at the tests')
  })

  test('60 characters cut at a word with …', () => {
    const line = 'Please read every file in the source folder and tell me which of them are unused'
    const title = sessionTitle(line)
    expect(title).toBe('Please read every file in the source folder and tell me…')
    expect(title?.replace(/…$/, '').length).toBeLessThanOrEqual(60)
    // Exactly 60 characters is kept whole.
    const sixty = 'a'.repeat(30) + ' ' + 'b'.repeat(29)
    expect(sessionTitle(sixty)).toBe(sixty)
    expect(sessionTitle(`${sixty} c`)).toBe(`${sixty}…`)
    expect(sessionTitle(`${sixty}b c`)).toBe(`${'a'.repeat(30)}…`)
  })

  test('a first word longer than 60 characters is cut at 60', () => {
    expect(sessionTitle('x'.repeat(90))).toBe(`${'x'.repeat(60)}…`)
  })

  test('runs of spaces collapse, and a message with no text has no title (negative)', () => {
    expect(sessionTitle('Explore   the\tauth  code')).toBe('Explore the auth code')
    expect(sessionTitle(' \n\t ')).toBeUndefined()
  })
})
