/** The two calls the data layer makes to the local API (architecture §4). */
import type { Command, CommandConflict, CommandResult } from '../../shared/commands.ts'
import type { MachineReport } from '../../shared/machine.ts'
import type { Store } from '../../shared/model.ts'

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
