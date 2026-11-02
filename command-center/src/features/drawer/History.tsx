import { useId } from 'react'
import type { HistoryEntry } from '../../../shared/model.ts'
import { StatusBadge } from '../../ds/atoms/StatusBadge'

/** 24-hour time, with the date ("Oct 16 · 13:59") when the entry is not from today (product/screens/task-drawer.md, History). */
export function entryTime(at: number, now: number): string {
  const when = new Date(at)
  const clock = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (when.toDateString() === new Date(now).toDateString()) return clock
  return `${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${clock}`
}

/** What happened to the task, newest first (R-TASK-1). `now` is for tests. */
export function History({ entries, now = Date.now() }: { entries: HistoryEntry[]; now?: number }) {
  const heading = useId()
  // Entries are stored oldest first; reversing first keeps two entries of the same instant in newest-first order.
  const newest = [...entries].reverse().sort((a, b) => b.at - a.at)
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2">
      <h3 id={heading} className="small m-0 font-semibold">
        History
      </h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {newest.map((entry) => (
          <li key={`${entry.at}-${entry.text}`} className="flex flex-wrap items-center gap-2">
            <time className="mono-sm text-muted" dateTime={new Date(entry.at).toISOString()}>
              {entryTime(entry.at, now)}
            </time>
            <StatusBadge status={entry.status} />
            <span className="small text-ink-2 min-w-0">{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
