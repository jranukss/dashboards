/** The words Home's agenda builds from the calendar cache and the clock (product/components/organisms/AgendaPanel.md). */
import type { CalendarCache } from '../../shared/model.ts'
import type { AgendaPanelProps } from '../ds/organisms/AgendaPanel'
import type { MeetingRowProps } from '../ds/molecules/MeetingRow'

const MINUTE = 60_000
const pad2 = (n: number) => String(n).padStart(2, '0')

/** The 24-hour clock of an instant, "09:40". */
export const timeOf = (at: number) => `${pad2(new Date(at).getHours())}:${pad2(new Date(at).getMinutes())}`

/** "25 min", "1 h", "1 h 5 min": a number of whole minutes. */
export function span(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** The meetings still to come or on: those that have not ended, in start order (a meeting drops off at its end). */
export const remaining = (events: CalendarCache['events'], now: number) => events.filter((e) => e.end > now).sort((a, b) => a.start - b.start)

/** Minutes to a start, rounded up, so "in 1 min" holds until the start itself. */
const minutesTo = (start: number, now: number) => Math.ceil((start - now) / MINUTE)

/** The rows: the first as the callout ("in 25 min", or "Now" once it has started), the rest plain. */
export function meetingRows(events: CalendarCache['events'], now: number): MeetingRowProps[] {
  return remaining(events, now).map((e, i) => {
    const minutes = Math.max(1, Math.round((e.end - e.start) / MINUTE))
    const meta = [span(minutes), e.meta].filter(Boolean).join(' · ')
    const row: MeetingRowProps = { time: timeOf(e.start), title: e.title, meta, joinUrl: e.joinUrl }
    if (i > 0) return row
    const started = e.start <= now
    return { ...row, end: timeOf(e.end), next: true, now: started, startsIn: started ? 'Now' : `in ${span(minutesTo(e.start, now))}` }
  })
}

/** The header's meeting text, or undefined when the calendar has not said (no cache, unavailable, not connected). */
export function nextMeetingText(cache: CalendarCache | undefined, now: number): string | undefined {
  if (!cache || (cache.state !== 'ok' && cache.state !== 'stale')) return undefined
  const [next] = remaining(cache.events, now)
  if (!next) return 'No more meetings today'
  return next.start <= now ? 'Next meeting now' : `Next meeting in ${span(minutesTo(next.start, now))}`
}

/** How long ago the cache was filled: "just now", "4 min ago", "2 h ago". */
function ago(fetchedAt: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - fetchedAt) / MINUTE)
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`
}

/** The panel's state and source line. With no cache at all the calendar is unavailable (nothing has been read yet). */
export function sourceLine(cache: CalendarCache | undefined, now: number): { state: NonNullable<AgendaPanelProps['state']>; source?: string } {
  if (!cache) return { state: 'unavailable' }
  if (cache.fetchedAt === undefined || cache.state === 'unavailable' || cache.state === 'disconnected') return { state: cache.state }
  if (cache.state === 'stale') return { state: 'stale', source: `Couldn't refresh from Google Calendar · last updated ${timeOf(cache.fetchedAt)}` }
  return { state: 'ok', source: `From Google Calendar · updated ${ago(cache.fetchedAt, now)} · refreshes every 10 min` }
}
