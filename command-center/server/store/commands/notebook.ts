/**
 * Weekly sync notebook commands (architecture §4.1): the client list, the notes and the Assistant's
 * instructions. Clients are never deleted, only marked `removedAt`, so past notes keep their name.
 * Conflicts return the notebook as it is now in `fields.notebooks`.
 */
import { randomUUID } from 'node:crypto'
import { CLIENT_NAME_MAX, INSTRUCTIONS_MAX, sameName } from '../../../shared/notebook.ts'
import type { EntryFields } from '../../../shared/commands.ts'
import type { Notebook, NotebookClient, NotebookEntry, PendingDelete, Store } from '../../../shared/model.ts'
import { Conflict, Refused } from './errors.ts'
import { idOf, isText, setOf } from './input.ts'
import type { Handler, Input } from './input.ts'

const ENTRY_FIELDS: readonly string[] = ['text', 'clientId'] satisfies (keyof EntryFields)[]

/** The weekly sync notebook, made empty on first use: a new store has none (R-DATA-8). */
export function notebookOf(draft: Store): Notebook {
  let notebook = draft.notebooks.find((n) => n.id === 'weekly-sync')
  if (!notebook) {
    notebook = { id: 'weekly-sync', name: 'Weekly sync notes', dueWeekday: 2, clients: [], instructions: '', entries: [] }
    draft.notebooks.push(notebook)
  }
  return notebook
}

/** A 409 carrying the notebook as it is now. */
const stale = (notebook: Notebook) => new Conflict([], { fields: { notebooks: [notebook] } })

function clientName(value: unknown): string {
  const text = isText(value) ? value.trim() : ''
  if (!text || text.length > CLIENT_NAME_MAX) throw new Refused(`Give the client a name of up to ${CLIENT_NAME_MAX} characters.`)
  return text
}

/** Refuses a name a listed client already has, ignoring case; removed clients are not in the list. */
function assertNameFree(notebook: Notebook, name: string, self?: NotebookClient) {
  if (notebook.clients.some((c) => c !== self && c.removedAt === undefined && sameName(c.name, name))) throw new Refused(`${name} is already in the list.`)
}

function findClient(notebook: Notebook, payload: Input): NotebookClient {
  const id = idOf(payload)
  const client = notebook.clients.find((c) => c.id === id)
  if (!client) throw stale(notebook)
  return client
}

/** Adds a client at the end of the list; a removed client of the same name comes back with its notes. */
export const addClient: Handler = (draft, payload) => {
  const notebook = notebookOf(draft)
  const name = clientName(payload.name)
  assertNameFree(notebook, name)
  const removed = notebook.clients.find((c) => c.removedAt !== undefined && sameName(c.name, name))
  if (removed) {
    notebook.clients = notebook.clients.filter((c) => c !== removed)
    delete removed.removedAt
    removed.name = name
    notebook.clients.push(removed)
  } else {
    notebook.clients.push({ id: randomUUID(), name })
  }
}

export const renameClient: Handler = (draft, payload, expect) => {
  const notebook = notebookOf(draft)
  const client = findClient(notebook, payload)
  if (client.removedAt !== undefined) throw new Refused(`${client.name} was removed.`)
  if (!isText(expect.name)) throw new Refused("The change didn't say what it expected to find.")
  if (expect.name !== client.name) throw stale(notebook)
  const name = clientName(payload.name)
  assertNameFree(notebook, name, client)
  client.name = name
}

export const removeClient: Handler = (draft, payload, _expect, now) => {
  const notebook = notebookOf(draft)
  const client = findClient(notebook, payload)
  if (client.removedAt !== undefined) throw stale(notebook)
  client.removedAt = now
}

export const undoRemoveClient: Handler = (draft, payload) => {
  const notebook = notebookOf(draft)
  const client = findClient(notebook, payload)
  if (client.removedAt === undefined) throw stale(notebook)
  assertNameFree(notebook, client.name, client)
  delete client.removedAt
}

function findEntry(notebook: Notebook, payload: Input): NotebookEntry {
  const id = idOf(payload)
  const entry = notebook.entries.find((e) => e.id === id)
  if (!entry) throw stale(notebook)
  return entry
}

/** Edits a note's text or moves it to another client; `raw` keeps the words Juan first typed. */
export const patchEntry: Handler = (draft, payload, expect) => {
  const notebook = notebookOf(draft)
  const entry = findEntry(notebook, payload)
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !ENTRY_FIELDS.includes(f))) throw new Refused("That field can't be changed.")
  if (fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  if (fields.some((f) => expect[f] !== entry[f as keyof EntryFields])) throw stale(notebook)

  if (Object.hasOwn(changes, 'text')) {
    const text = isText(changes.text) ? changes.text.trim() : ''
    if (!text) throw new Refused("A note can't be empty.")
    entry.text = text
  }
  if (Object.hasOwn(changes, 'clientId')) {
    const client = notebook.clients.find((c) => c.id === changes.clientId)
    if (!client) throw new Refused('That client is not in the list.')
    if (client.removedAt !== undefined && client.id !== entry.clientId) throw new Refused(`${client.name} was removed.`)
    entry.clientId = client.id
  }
}

/** Takes the note out of the notebook and keeps it in a pending delete until Undo or finalize (Q-047). */
export const deleteEntry: Handler = (draft, payload, _expect, now) => {
  const notebook = notebookOf(draft)
  const entry = findEntry(notebook, payload)
  const pending: PendingDelete = { id: randomUUID(), kind: 'entry', recordId: entry.id, at: now, entry }
  notebook.entries = notebook.entries.filter((e) => e !== entry)
  draft.pendingDeletes.push(pending)
  return { pendingDeleteId: pending.id }
}

/** Puts the note back under the same client and week with its wording. */
export const undoDeleteEntry: Handler = (draft, payload) => {
  const notebook = notebookOf(draft)
  const id = idOf(payload)
  const pending = draft.pendingDeletes.find((d) => d.id === id && d.kind === 'entry' && d.entry)
  if (!pending?.entry) throw stale(notebook)
  draft.pendingDeletes = draft.pendingDeletes.filter((d) => d !== pending)
  notebook.entries.push(pending.entry)
}

/** Sets the Assistant's instructions, or empties them with `reset`: empty means the default text. */
export const setInstructions: Handler = (draft, payload, expect) => {
  const notebook = notebookOf(draft)
  if (!isText(expect.instructions)) throw new Refused("The change didn't say what it expected to find.")
  if (expect.instructions !== notebook.instructions) throw stale(notebook)
  if (payload.reset === true) notebook.instructions = ''
  else if (isText(payload.text)) {
    if (payload.text.length > INSTRUCTIONS_MAX) throw new Refused(`The instructions are too long. Keep them to ${INSTRUCTIONS_MAX.toLocaleString('en-US')} characters or fewer.`)
    notebook.instructions = payload.text
  } else throw new Refused('The instructions must be text.')
}
