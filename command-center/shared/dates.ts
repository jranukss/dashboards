/**
 * Calendar rules shared by client and server. Every "day" is a local calendar day that starts at
 * local midnight, so daylight-saving changes never move a week boundary or a due group.
 */

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** Local date as YYYY-MM-DD. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const parseIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** True for a real local calendar date written as YYYY-MM-DD (no rollover such as 2026-02-30). Callers check `due` with it at the API boundary. */
export const isIsoDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoDate(parseIso(s)) === s

const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)

/** Whole calendar days from `from` to `to`, counted on the dates alone (no clock, no DST). */
const daysBetween = (from: Date, to: Date) =>
  Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / DAY)

export interface Week {
  /** First day, the day after the previous due day (a Wednesday for weekly sync). */
  start: string
  /** Last day, which is also the due day. */
  end: string
  due: string
}

/** The week a moment belongs to. Weekly sync is due Tuesday, so a week runs Wednesday through Tuesday. */
export function weekOf(date: Date, dueWeekday = 2): Week {
  const due = addDays(date, (dueWeekday - date.getDay() + 7) % 7)
  const end = isoDate(due)
  return { start: isoDate(addDays(due, -6)), end, due: end }
}

export type DueGroup = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'later'

/** Due dates page group for a task due on `due` (YYYY-MM-DD). A task due today is never overdue. */
export function dueGroup(due: string, today: Date): DueGroup {
  const days = daysBetween(today, parseIso(due))
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days <= 7) return 'next7'
  return 'later'
}

/** Distance to a due date: "in 7 d", "tomorrow", "today", "2 d late". */
export function relative(due: string, today: Date): string {
  const days = daysBetween(today, parseIso(due))
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1) return `in ${days} d`
  return `${-days} d late`
}

/** How long something has been going: "now", "N min", "N h", then the start date ("Oct 16"). */
export function duration(ms: number, now = Date.now()): string {
  if (!Number.isFinite(ms) || ms < MIN) return 'now'
  if (ms < HOUR) return `${Math.floor(ms / MIN)} min`
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h`
  return new Date(now - ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
