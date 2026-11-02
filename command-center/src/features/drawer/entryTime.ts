/** 24-hour time, with the date ("Oct 16 · 13:59") when the entry is not from today (product/screens/task-drawer.md, History). */
export function entryTime(at: number, now: number): string {
  const when = new Date(at)
  const clock = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (when.toDateString() === new Date(now).toDateString()) return clock
  return `${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${clock}`
}
