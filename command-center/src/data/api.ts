/** The two calls the data layer makes to the local API (architecture §4). */
import type { Command, CommandConflict, CommandResult } from '../../shared/commands.ts'
import type { MachineReport } from '../../shared/machine.ts'
import type { Store } from '../../shared/model.ts'
import type { FolderReason } from './folderReasons.ts'
import { isFolderReason } from './folderReasons.ts'

/** What `POST /api/commands` answered, or `unreachable` when nothing did. */
export type CommandReply =
  | { kind: 'ok'; result: CommandResult }
  | { kind: 'conflict'; conflict: CommandConflict }
  | { kind: 'refused'; error: string }
  | { kind: 'unreachable' }

/** `GET /api/state`: the whole store and the revision of the event stream it is current as of. */
export async function fetchState(): Promise<{ store: Store; rev: number }> {
  const res = await fetch('/api/state')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `connId` is the id this tab's event stream was given; the server finalizes a delete when that stream closes. */
export async function postCommand(command: Command, connId?: string): Promise<CommandReply> {
  let res: Response
  try {
    res = await fetch('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(connId && { 'x-cc-conn': connId }) },
      body: JSON.stringify(command),
    })
  } catch {
    return { kind: 'unreachable' }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { kind: 'ok', result: body as CommandResult }
  if (res.status === 409) return { kind: 'conflict', conflict: body as CommandConflict }
  return { kind: 'refused', error: String(body?.error ?? `The server answered ${res.status}.`) }
}

/** `GET /api/machine`: what Command Center found on this computer (the sidebar's status lines). */
export async function fetchMachine(): Promise<MachineReport> {
  const res = await fetch('/api/machine')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `GET /api/projects/:id/claude-md`: whether the project's folder is still here and holds a CLAUDE.md. */
export async function fetchClaudeMd(projectId: string): Promise<{ exists: boolean; folderMissing: boolean }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/claude-md`)
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `POST /api/folders/check`: one folder, usable, used by a project, or never a project (R-OS-10, R-PROJ-2). */
export type FolderCheck =
  | { ok: false; reason: FolderReason }
  | { ok: true; path: string; claudeMd?: boolean; usedBy?: { id: string; name: string; archived: boolean }; notProject?: 'home' | 'temp' }

export async function checkFolder(folder: string): Promise<FolderCheck> {
  const res = await fetch('/api/folders/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folder }) })
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** A folder Claude has worked in that is not a project yet. */
export interface FolderSuggestion {
  folder: string
  name: string
  lastActivityAt: number
}

/** `GET /api/folders/suggestions`, newest first. */
export async function folderSuggestions(): Promise<FolderSuggestion[]> {
  const res = await fetch('/api/folders/suggestions')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `POST /api/folders/pick` (Browse): the folder Juan chose, or `cancelled`. Throws when the picker could not open. */
export async function pickFolder(): Promise<{ path: string } | { cancelled: true }> {
  const res = await fetch('/api/folders/pick', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** What `PUT /api/projects/:id/claude-md` answered, or why it didn't (`error` is written for Juan; `reason` is set when the folder can't be used). */
export type ClaudeMdWrite = { ok: true } | { ok: false; error: string; reason?: FolderReason }

/** Creates the project's CLAUDE.md from the typed instructions. Never rejects. */
export async function createClaudeMd(projectId: string, text: string): Promise<ClaudeMdWrite> {
  let res: Response
  try {
    res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/claude-md`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { ok: true }
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`), ...(isFolderReason(body?.reason) && { reason: body.reason }) }
}
