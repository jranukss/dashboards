import { describe, expect, it } from 'vitest'
import type { Notebook } from '../../shared/model.ts'
import { dueText, noteCount, weekRange, weeklyView } from './weeklyView.ts'

const at = (day: number) => new Date(2026, 9, day, 12).getTime()
const notebook = (over: Partial<Notebook> = {}): Notebook => ({
  id: 'weekly-sync',
  name: 'Weekly sync notes',
  dueWeekday: 2,
  instructions: '',
  clients: [
    { id: 'a', name: 'Acme' },
    { id: 'b', name: 'Globex' },
    { id: 'h', name: 'Hooli Old', removedAt: 1 },
  ],
  entries: [
    { id: 'n1', clientId: 'a', text: 'one', raw: 'one', at: at(15), cycle: '2026-10-20' },
    { id: 'n2', clientId: 'h', text: 'old', raw: 'old', at: at(8), cycle: '2026-10-13' },
    { id: 'n3', clientId: 'b', text: 'three', raw: 'three', at: at(9), cycle: '2026-10-13' },
    { id: 'n4', clientId: 'h', text: 'older', raw: 'older', at: at(1), cycle: '2026-10-06' },
  ],
  ...over,
})

describe('weeklyView', () => {
  it('names the week and the days left (AC 1)', () => {
    expect(weekRange('2026-10-20')).toBe('Wed, Oct 14 – Tue, Oct 20')
    expect(dueText('2026-10-17', '2026-10-20')).toBe('Due Tuesday · in 3 days')
    expect(dueText('2026-10-19', '2026-10-20')).toBe('Due Tuesday · in 1 day')
    expect(dueText('2026-10-20', '2026-10-20')).toBe('Due today')
    expect(noteCount(1)).toBe('1 note')
    expect(noteCount(0)).toBe('0 notes')
  })

  it('shows every active client, empty ones included, and this week only (AC 3)', () => {
    const view = weeklyView(notebook(), '2026-10-17')
    expect(view.due).toBe('2026-10-20')
    expect(view.count).toBe(1)
    expect(view.current.map((g) => [g.client.name, g.notes.length])).toEqual([['Acme', 1], ['Globex', 0]])
  })

  it('moves last week into the past at Wednesday 00:00 and starts the new week empty (AC 2)', () => {
    const tuesday = weeklyView(notebook(), '2026-10-20')
    expect(tuesday.count).toBe(1)
    expect(tuesday.past.map((w) => w.due)).toEqual(['2026-10-13', '2026-10-06'])
    const wednesday = weeklyView(notebook(), '2026-10-21')
    expect(wednesday.due).toBe('2026-10-27')
    expect(wednesday.count).toBe(0)
    expect(wednesday.current.every((g) => g.notes.length === 0)).toBe(true)
    expect(wednesday.past.map((w) => [w.due, w.count])).toEqual([['2026-10-20', 1], ['2026-10-13', 2], ['2026-10-06', 1]])
  })

  it('keeps a removed client under its name where it has notes, newest week first (AC 4)', () => {
    const [last] = weeklyView(notebook(), '2026-10-17').past
    expect(last.range).toBe('Wed, Oct 7 – Tue, Oct 13')
    expect(last.groups.map((g) => [g.client.name, g.notes.map((n) => n.text)])).toEqual([['Globex', ['three']], ['Hooli Old', ['old']]])
    const thisWeek = weeklyView(notebook({ entries: [{ id: 'x', clientId: 'h', text: 'late', raw: 'late', at: at(15), cycle: '2026-10-20' }] }), '2026-10-17')
    expect(thisWeek.current.map((g) => g.client.name)).toEqual(['Acme', 'Globex', 'Hooli Old'])
  })

  it('has no clients before a notebook exists (AC 5)', () => {
    expect(weeklyView(undefined, '2026-10-17')).toMatchObject({ hasClients: false, current: [], past: [], count: 0 })
    expect(weeklyView(notebook({ clients: [{ id: 'h', name: 'Hooli Old', removedAt: 1 }], entries: [] }), '2026-10-17').hasClients).toBe(false)
  })
})
