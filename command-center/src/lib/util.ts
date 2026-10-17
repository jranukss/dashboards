export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`

export const MIN = 60_000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR

export function ago(ts: number, now = Date.now()): string {
  const d = Math.max(0, now - ts)
  if (d < 45_000) return 'just now'
  if (d < HOUR) return `${Math.round(d / MIN)} min ago`
  if (d < DAY) return `${Math.round(d / HOUR)} h ago`
  return `${Math.round(d / DAY)} d ago`
}

export function waitedFor(ts: number, now = Date.now()): string {
  const d = Math.max(0, now - ts)
  if (d < MIN) return 'just now'
  if (d < HOUR) return `${Math.round(d / MIN)} min`
  return `${Math.round(d / HOUR)} h`
}

export function clock(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function countdown(start: number, end: number, now = Date.now()): string {
  if (now >= start && now < end) return 'now'
  const d = start - now
  if (d < MIN) return 'in < 1 min'
  if (d < HOUR) return `in ${Math.ceil(d / MIN)} min`
  const h = Math.floor(d / HOUR)
  const m = Math.round((d % HOUR) / MIN)
  return m ? `in ${h} h ${m} min` : `in ${h} h`
}

export function duration(start: number, end: number): string {
  const m = Math.round((end - start) / MIN)
  return m >= 60 ? `${m / 60} h` : `${m} min`
}

export function todayISO(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * DAY)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** Next date (ISO) for a weekday name; today counts only if `allowToday`. */
export function nextWeekday(name: string, allowToday = false): string | undefined {
  const i = WEEKDAYS.indexOf(name.slice(0, 3).toLowerCase())
  if (i < 0) return undefined
  const today = new Date().getDay()
  let diff = (i - today + 7) % 7
  if (diff === 0 && !allowToday) diff = 7
  return todayISO(diff)
}

/** A YYYY-MM-DD string as a local date. */
export const parseISODate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Whole days from today until the date: 0 today, 1 tomorrow, negative when overdue. */
export const daysUntil = (iso: string) => Math.round((parseISODate(iso).getTime() - new Date(new Date().toDateString()).getTime()) / DAY)

/** What Claude is asked when it starts on a task: the title, then the description when there is one. */
export const taskPrompt = (title: string, description?: string) => (description?.trim() ? `${title.trim()}\n\n${description.trim()}` : title.trim())

export function formatDue(iso?: string): string {
  if (!iso) return ''
  const date = parseISODate(iso)
  const diff = daysUntil(iso)
  if (diff === 0) return 'due today'
  if (diff === 1) return 'due tomorrow'
  if (diff < 0) return `overdue ${-diff} d`
  if (diff < 7) return `due ${date.toLocaleDateString('en-US', { weekday: 'short' })}`
  return `due ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
}

export function longDate(ts = Date.now()): string {
  return new Date(ts).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

export function greeting(ts = Date.now()): string {
  const h = new Date(ts).getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
