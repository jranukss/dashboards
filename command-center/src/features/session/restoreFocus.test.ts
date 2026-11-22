import { afterEach, describe, expect, test, vi } from 'vitest'
import { describeFocus, restoreFocus } from './restoreFocus'

afterEach(() => {
  document.body.replaceChildren()
  vi.useRealTimers()
})

describe('T16.02 describeFocus', () => {
  test('names an element by its id, its label or its link target, and nothing else (negative)', () => {
    document.body.innerHTML = '<button id="open">Open</button><button aria-label="Open conversation">x</button><a href="/projects/p-1">P</a><button>plain</button>'
    const [byId, byLabel, link, plain] = Array.from(document.body.children)
    expect(describeFocus(byId!)).toBe('#open')
    expect(describeFocus(byLabel!)).toBe('button[aria-label="Open conversation"]')
    expect(describeFocus(link!)).toBe('a[href="/projects/p-1"]')
    expect(describeFocus(plain!)).toBeUndefined()
    expect(describeFocus(document.body)).toBeUndefined()
    expect(describeFocus(null)).toBeUndefined()
  })
})

describe('T16.02 restoreFocus', () => {
  test('focuses the element once the page it lives on has rendered, and gives up quietly when it never does', () => {
    vi.useFakeTimers()
    restoreFocus('#opener')
    vi.advanceTimersByTime(100)
    document.body.innerHTML = '<button id="opener">Open</button>'
    vi.advanceTimersByTime(100)
    expect(document.getElementById('opener')).toHaveFocus()

    document.body.replaceChildren()
    restoreFocus('#never', 2)
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow()
    restoreFocus(undefined)
    expect(vi.getTimerCount()).toBe(0)
  })
})
