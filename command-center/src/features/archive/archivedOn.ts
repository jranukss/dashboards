/** "Oct 17", with the year when it is not this one ("Oct 17, 2025"). */
export function archivedOn(closedAt: number, now = new Date()): string {
  const date = new Date(closedAt)
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(!sameYear && { year: 'numeric' }) })
}
