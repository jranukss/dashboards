import type { Notebook } from './model.ts'

/** A note as one bullet: its lines trimmed, blank lines dropped, and the lines after the first indented so the note stays one bullet. */
const bullet = (text: string) =>
  `- ${text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n  ')}`

/**
 * The plain report for the week due on `cycle` (R-NB-2): for each client with notes that week, in Clients-list order, its name
 * on a line and then "- ‹note›" per note, oldest first. No title, dates, blank lines or formatting. Empty when the week has no notes.
 */
export function weekReport(notebook: Notebook | undefined, cycle: string): string {
  const entries = (notebook?.entries ?? []).filter((e) => e.cycle === cycle && e.text.trim())
  const lines: string[] = []
  for (const client of notebook?.clients ?? []) {
    const notes = entries.filter((e) => e.clientId === client.id).sort((a, b) => a.at - b.at)
    if (notes.length) lines.push(client.name, ...notes.map((n) => bullet(n.text)))
  }
  return lines.join('\n')
}
