import { describe, expect, it } from 'vitest'
import type { ChatItem } from '../../../shared/chat.ts'
import type { SwitchMark } from '../../../shared/model.ts'
import { applySwitchMarks, withMark } from './switchMarks.ts'

const stopped = (id: string, at: number): ChatItem => ({ kind: 'result', id, at, durationMs: 0, costUsd: 0, isError: false, interrupted: true })
const said = (id: string, at: number): ChatItem => ({ kind: 'claude', id, at, text: id })
const mark = (over: Partial<SwitchMark> = {}): SwitchMark => ({ at: 10_000, until: 11_000, from: 'chat', to: 'terminal', ...over })
const whole = { first: true, latest: true }
const ids = (items: ChatItem[]) => items.map((i) => i.id)

describe('applySwitchMarks (T17.07)', () => {
  it('drops an interrupt marker inside a switch window', () => {
    const items = [said('a', 9000), stopped('m1', 10_500), stopped('m2', 8500 + 1), stopped('m3', 13_000)]
    // m1 is inside the window, m2 is within 2 s before `at`, m3 is within 2 s after `until`.
    expect(ids(applySwitchMarks(items, [mark()], whole))).toEqual(['a'])
  })

  it('keeps an interrupt marker outside every window (Juan\'s own Stop)', () => {
    const items = [stopped('early', 7999), stopped('late', 13_001), said('a', 9000)]
    expect(ids(applySwitchMarks(items, [mark()], whole))).toEqual(['early', 'late', 'a'])
    // A window never takes a result that is not an interrupt.
    const ended: ChatItem = { kind: 'result', id: 'r', at: 10_500, durationMs: 1, costUsd: 0, isError: false }
    expect(ids(applySwitchMarks([ended], [mark()], whole))).toEqual(['r'])
  })

  it('adds a cancelled receipt with reason switch and switchedTo, sorted by time', () => {
    const cancelled = [
      { promptKind: 'permission' as const, line: 'Run `npm test`?', at: 5000 },
      { promptKind: 'question' as const, line: 'Which one?', at: 6000 },
    ]
    const items = [said('a', 4000), said('b', 5500), said('c', 7000)]
    const out = applySwitchMarks(items, [mark({ at: 7000, until: 7100, to: 'chat', cancelled })], whole)
    expect(ids(out)).toEqual(['a', 'sw:7000:0', 'b', 'sw:7000:1', 'c'])
    expect(out[1]).toEqual({ kind: 'cancelled', id: 'sw:7000:0', at: 5000, promptKind: 'permission', reason: 'switch', switchedTo: 'chat', line: 'Run `npm test`?' })
  })

  it('a receipt shows on exactly one page', () => {
    const cancelled = [{ promptKind: 'plan' as const, line: 'Plan?', at: 5000 }]
    const marks = [mark({ cancelled })]
    const pages = [
      { items: [said('a', 1000), said('b', 3000)], span: { first: true, latest: false, until: 4000 } },
      { items: [said('c', 4000), said('d', 6000)], span: { first: false, latest: false, until: 7000 } },
      { items: [said('e', 7000)], span: { first: false, latest: true } },
    ]
    const shown = pages.map((p) => ids(applySwitchMarks(p.items, marks, p.span)).filter((id) => id.startsWith('sw:')))
    expect(shown).toEqual([[], ['sw:10000:0'], []])

    // A receipt before the first line still shows, on the first page only; one after the last shows on the latest.
    const edges = [mark({ at: 1, cancelled: [{ promptKind: 'plan', line: 'x', at: 500 }] }), mark({ at: 2, cancelled: [{ promptKind: 'plan', line: 'y', at: 9000 }] })]
    expect(pages.map((p) => ids(applySwitchMarks(p.items, edges, p.span)).filter((id) => id.startsWith('sw:')))).toEqual([['sw:1:0'], [], ['sw:2:0']])
  })

  it('no marks: items unchanged', () => {
    const items = [stopped('m', 10_500), said('a', 1)]
    expect(applySwitchMarks(items, undefined, whole)).toBe(items)
    expect(applySwitchMarks(items, [], whole)).toBe(items)
  })
})

describe('withMark', () => {
  it('appends and keeps the last 20', () => {
    const marks = Array.from({ length: 20 }, (_, i) => mark({ at: i }))
    const next = withMark(marks, mark({ at: 99 }))
    expect(next).toHaveLength(20)
    expect(next[0]!.at).toBe(1)
    expect(next.at(-1)!.at).toBe(99)
    expect(withMark(undefined, mark())).toHaveLength(1)
  })
})
