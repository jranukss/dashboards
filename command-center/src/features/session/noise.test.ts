import { describe, expect, test } from 'vitest'
import { lookingAtSession } from './noise.ts'

describe('T16.03 the noise rule', () => {
  test('toast and notification are suppressed for the focused session page only', () => {
    expect(lookingAtSession('s-1', '/sessions/s-1', true)).toBe(true)
    // Another session, another page, or a window that is not in front: Juan is not looking at it.
    expect(lookingAtSession('s-1', '/sessions/s-2', true)).toBe(false)
    expect(lookingAtSession('s-1', '/', true)).toBe(false)
    expect(lookingAtSession('s-1', '/projects/p-1', true)).toBe(false)
    expect(lookingAtSession('s-1', '/sessions/s-1', false)).toBe(false)
  })

  test('a task with no session of the app is never suppressed, and an id with odd characters matches its encoded route (negative)', () => {
    expect(lookingAtSession(undefined, '/sessions/undefined', true)).toBe(false)
    expect(lookingAtSession('a b', '/sessions/a%20b', true)).toBe(true)
    expect(lookingAtSession('s-1', '/sessions/s-1/extra', true)).toBe(false)
  })
})
