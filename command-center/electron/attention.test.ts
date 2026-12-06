import { describe, expect, it, vi } from 'vitest'
import { badgeText, createAttention, viewOf } from './attention.ts'
import type { WindowState } from './attention.ts'

function setup(initial: Partial<WindowState> = {}) {
  const win: WindowState = { exists: true, visible: false, focused: false, ...initial }
  const changes = vi.fn()
  const tracker = createAttention({ window: () => win, onChange: changes })
  return { win, changes, tracker }
}

describe('T20.09 attention', () => {
  it('waiting count drives attention, tooltip and status row; going back to zero clears them (AC 1, AC 2)', () => {
    const { tracker } = setup()
    expect(tracker.view()).toEqual({ attention: false, tooltip: 'Command Center', statusRow: undefined, badge: '' })
    tracker.numbers({ waiting: 1, working: 1 })
    expect(tracker.view()).toEqual({ attention: true, tooltip: 'Command Center · 1 waiting for you', statusRow: '1 waiting for you', badge: '1' })
    tracker.numbers({ waiting: 3, working: 3 })
    expect(tracker.view()).toMatchObject({ tooltip: 'Command Center · 3 waiting for you', statusRow: '3 waiting for you', badge: '3' })
    tracker.numbers({ waiting: 0, working: 0 })
    expect(tracker.view()).toEqual({ attention: false, tooltip: 'Command Center', statusRow: undefined, badge: '' })
  })

  it('finished sets unseen unless the window is visible and focused; show alone keeps it; focus clears it; the number never moves (AC 3, AC 3a, AC 4)', () => {
    const { tracker, win } = setup({ exists: true, visible: false, focused: false })
    tracker.finished()
    expect(tracker.view()).toEqual({ attention: true, tooltip: 'Command Center · Claude finished', statusRow: 'Claude finished', badge: '' })
    // Shown without focus: still unseen.
    win.visible = true
    tracker.windowChanged()
    expect(tracker.view().attention).toBe(true)
    // Focus while visible: seen.
    win.focused = true
    tracker.windowChanged()
    expect(tracker.view()).toEqual({ attention: false, tooltip: 'Command Center', statusRow: undefined, badge: '' })

    // Visible and focused: a finish is something Juan can see.
    tracker.finished()
    expect(tracker.view().attention).toBe(false)
    // Visible but behind another app: unseen.
    win.focused = false
    tracker.finished()
    expect(tracker.view().attention).toBe(true)
  })

  it('no window at all (macOS closed) is unseen, and a window made and focused later clears it', () => {
    const { tracker, win } = setup({ exists: false, visible: false, focused: false })
    tracker.finished()
    expect(tracker.view().attention).toBe(true)
    Object.assign(win, { exists: true, visible: true, focused: true })
    tracker.windowChanged()
    expect(tracker.view().attention).toBe(false)
  })

  it('a waiting prompt shows attention even while the window is focused (AC 4)', () => {
    const { tracker } = setup({ visible: true, focused: true })
    tracker.numbers({ waiting: 1, working: 1 })
    expect(tracker.view().attention).toBe(true)
    tracker.numbers({ waiting: 0, working: 0 })
    expect(tracker.view().attention).toBe(false)
  })

  it('waiting wins over a finish, which wins over working, in the tooltip and the status row (AC 4a)', () => {
    const { tracker } = setup()
    tracker.numbers({ waiting: 0, working: 1 })
    expect(tracker.view()).toMatchObject({ attention: false, tooltip: 'Command Center', statusRow: '1 Claude session working' })
    tracker.numbers({ waiting: 0, working: 2 })
    expect(tracker.view().statusRow).toBe('2 Claude sessions working')
    tracker.finished()
    expect(tracker.view()).toMatchObject({ attention: true, tooltip: 'Command Center · Claude finished', statusRow: 'Claude finished' })
    tracker.numbers({ waiting: 1, working: 2 })
    expect(tracker.view()).toMatchObject({ tooltip: 'Command Center · 1 waiting for you', statusRow: '1 waiting for you' })
    expect(viewOf({ waiting: 0, working: 0, unseenFinished: false }).statusRow).toBeUndefined()
  })

  it('badge text: empty at 0, the count, then 99+ (AC 4b)', () => {
    expect(badgeText(0)).toBe('')
    expect(badgeText(1)).toBe('1')
    expect(badgeText(99)).toBe('99')
    expect(badgeText(100)).toBe('99+')
    expect(badgeText(120)).toBe('99+')
    const { tracker } = setup()
    tracker.numbers({ waiting: 120, working: 120 })
    expect(tracker.view().badge).toBe('99+')
  })

  it('a finished turn changes no number: the badge stays empty (AC 3, negative)', () => {
    const { tracker } = setup()
    tracker.finished()
    expect(tracker.view().badge).toBe('')
    tracker.numbers({ waiting: 2, working: 2 })
    tracker.finished()
    expect(tracker.view().badge).toBe('2')
  })

  it('a pipe that closed turns the helper\'s numbers off but keeps an unseen finish (AC 5)', () => {
    const { tracker } = setup()
    tracker.numbers({ waiting: 2, working: 3 })
    tracker.disconnected()
    expect(tracker.view()).toEqual({ attention: false, tooltip: 'Command Center', statusRow: undefined, badge: '' })
    tracker.finished()
    tracker.disconnected()
    expect(tracker.view().attention).toBe(true)
  })

  it('calls onChange only when something shown changed', () => {
    const { tracker, changes } = setup()
    tracker.numbers({ waiting: 0, working: 0 })
    tracker.windowChanged()
    expect(changes).not.toHaveBeenCalled()
    tracker.numbers({ waiting: 1, working: 1 })
    tracker.numbers({ waiting: 1, working: 4 })
    expect(changes).toHaveBeenCalledTimes(1)
    tracker.numbers({ waiting: 2, working: 4 })
    expect(changes).toHaveBeenCalledTimes(2)
  })
})
