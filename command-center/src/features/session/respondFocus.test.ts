import { describe, expect, test } from 'vitest'
import { RESPOND_STATE, respondFocus } from './respondFocus.ts'

describe('T16.03 where the session page puts focus when it opens', () => {
  test('Respond focuses the oldest card heading while a card waits', () => {
    expect(respondFocus(RESPOND_STATE, 1)).toBe('card')
    expect(respondFocus({ focus: 'card' }, 3)).toBe('card')
  })

  test('a plain-text question, a stopped session or a card answered meanwhile have no card: focus is in the message box', () => {
    expect(respondFocus(RESPOND_STATE, 0)).toBe('composer')
  })

  test('a session just started lands in the box, and any other way in lands on the title', () => {
    expect(respondFocus({ focus: 'composer' }, 2)).toBe('composer')
    expect(respondFocus(null, 2)).toBe('title')
    expect(respondFocus(undefined, 0)).toBe('title')
    expect(respondFocus({ focus: 'somewhere' }, 1)).toBe('title')
    expect(respondFocus('card', 1)).toBe('title')
  })
})
