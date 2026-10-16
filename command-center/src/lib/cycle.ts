import { DAY } from './util'

/** Local date as YYYY-MM-DD. */
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * The cycle a moment belongs to, identified by its last day (the due day).
 * Weekly sync: due Tuesday (dueWeekday 2), so a cycle runs Wednesday through Tuesday.
 */
export function cycleEnd(at: number, dueWeekday: number): string {
  const d = new Date(at)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + ((dueWeekday - d.getDay() + 7) % 7))
  return iso(d)
}

export function cycleStart(end: string): string {
  const d = parse(end)
  d.setDate(d.getDate() - 6)
  return iso(d)
}

export const previousCycle = (end: string) => {
  const d = parse(end)
  d.setDate(d.getDate() - 7)
  return iso(d)
}

const short = (s: string) => parse(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const plain = (s: string) => parse(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** "Wed, Oct 14 – Tue, Oct 20" */
export const cycleLabel = (end: string) => `${short(cycleStart(end))} – ${short(end)}`
/** "Oct 7 – Oct 13" */
export const cycleShortLabel = (end: string) => `${plain(cycleStart(end))} – ${plain(end)}`

/** Whole days until the cycle is due: 0 on the due day. */
export const daysLeft = (end: string, now = Date.now()) => Math.round((parse(end).getTime() - new Date(new Date(now).toDateString()).getTime()) / DAY)
