import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { HistoryEntry } from '../../../shared/model.ts'
import { entryTime } from './entryTime.ts'
import { History } from './History.tsx'

const at = (day: number, hour: number, minute: number) => new Date(2026, 9, day, hour, minute).getTime()
const now = at(20, 15, 0)

describe('T06.05 History', () => {
  it('T06.05 shows the newest entry first, with today as a 24-hour time and an earlier day with its date (AC 3)', () => {
    const entries: HistoryEntry[] = [
      { at: at(19, 9, 5), status: 'pending', text: 'Created' },
      { at: at(20, 14, 30), status: 'review', text: 'Moved to In review by Claude' },
    ]
    render(<History entries={entries} now={now} />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['14:30In reviewMoved to In review by Claude', 'Oct 19 · 09:05PendingCreated'])
  })

  it('T06.05 puts entries of the same instant in the order they happened, last one first', () => {
    const entries: HistoryEntry[] = [
      { at: now, status: 'pending', text: 'Created' },
      { at: now, status: 'progress', text: 'Moved to In progress' },
    ]
    render(<History entries={entries} now={now} />)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['15:00In progressMoved to In progress', '15:00PendingCreated'])
  })

  it('T06.05 names the list History', () => {
    render(<History entries={[]} now={now} />)
    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument()
  })

  it('T06.05 entryTime shows midnight as 00:00 on the 24-hour clock', () => {
    expect(entryTime(at(20, 0, 7), now)).toBe('00:07')
  })
})
