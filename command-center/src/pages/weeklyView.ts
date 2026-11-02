import type { Notebook, NotebookClient, NotebookEntry } from '../../shared/model.ts'
import { weekOf } from '../../shared/dates.ts'

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const DAY = { weekday: 'short', month: 'short', day: 'numeric' } as const
const dayName = (d: Date) => d.toLocaleDateString('en-US', DAY)

export const noteCount = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`

/** "Wed, Oct 14 – Tue, Oct 20" for the week whose due day is `due` (YYYY-MM-DD); weeks run Wednesday to Tuesday. */
export function weekRange(due: string): string {
  const end = parse(due)
  return `${dayName(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6))} – ${dayName(end)}`
}

/** "Due today", or "Due Tuesday · in 3 days" counted on calendar dates. */
export function dueText(today: string, due: string): string {
  const t = parse(today)
  const days = Math.round((Date.UTC(parse(due).getFullYear(), parse(due).getMonth(), parse(due).getDate()) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86_400_000)
  return days === 0 ? 'Due today' : `Due ${parse(due).toLocaleDateString('en-US', { weekday: 'long' })} · in ${days} ${days === 1 ? 'day' : 'days'}`
}

export interface ClientGroup {
  client: NotebookClient
  notes: Array<{ id: string; text: string; date: string }>
}

export interface PastWeek {
  due: string
  range: string
  count: number
  groups: ClientGroup[]
}

export interface WeeklyView {
  due: string
  range: string
  count: number
  /** Every active client in list order, then removed clients that have notes this week. */
  current: ClientGroup[]
  /** Newest first; clients with notes only. */
  past: PastWeek[]
  hasClients: boolean
}

const noteOf = (e: NotebookEntry) => ({ id: e.id, text: e.text, date: dayName(new Date(e.at)) })

/** Entries of one week grouped under their clients, in the order of the Clients list. */
function groupsOf(clients: NotebookClient[], entries: NotebookEntry[], keepEmpty: boolean): ClientGroup[] {
  return clients
    .map((client) => ({ client, notes: entries.filter((e) => e.clientId === client.id).sort((a, b) => a.at - b.at).map(noteOf) }))
    .filter((g) => g.notes.length > 0 || (keepEmpty && g.client.removedAt === undefined))
}

/** What the page shows for `today` (YYYY-MM-DD): the week it falls in and the weeks before it. A new week starts on Wednesday, so the view changes with `today` alone. */
export function weeklyView(notebook: Notebook | undefined, today: string): WeeklyView {
  const due = weekOf(parse(today), notebook?.dueWeekday).due
  const clients = notebook?.clients ?? []
  const entries = notebook?.entries ?? []
  const thisWeek = entries.filter((e) => e.cycle === due)
  const past = [...new Set(entries.map((e) => e.cycle).filter((c) => c < due))].sort().reverse().map((cycle) => {
    const inWeek = entries.filter((e) => e.cycle === cycle)
    return { due: cycle, range: weekRange(cycle), count: inWeek.length, groups: groupsOf(clients, inWeek, false) }
  })
  return { due, range: weekRange(due), count: thisWeek.length, current: groupsOf(clients, thisWeek, true), past, hasClients: clients.some((c) => c.removedAt === undefined) }
}

