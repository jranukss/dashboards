/** The two calls the data layer makes to the local API (architecture §4). */
import type { ParseResult } from '../../shared/commandBar.ts'
import type { Command, CommandConflict, CommandResult } from '../../shared/commands.ts'
import type { CostSummary } from '../../shared/costs.ts'
import type { HostInfo } from '../../shared/host.ts'
import type { MachineReport } from '../../shared/machine.ts'
import type { HooksRecord, Store, TaskChat } from '../../shared/model.ts'
import type { FolderReason } from './folderReasons.ts'
import { FOLDER_REASON_TEXT, isFolderReason } from './folderReasons.ts'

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

/** A command that has not been answered after this long is given up as unreachable (BUG-071). */
export const COMMAND_TIMEOUT_MS = 30_000

/** `keepalive` lets the request finish after the page is gone (a reload). `connId` is the id this tab's event stream was given; the server finalizes a delete when that stream closes. */
export async function postCommand(command: Command, connId?: string, keepalive?: boolean): Promise<CommandReply> {
  let res: Response
  try {
    res = await fetch('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(connId && { 'x-cc-conn': connId }) },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
      ...(keepalive && { keepalive }),
    })
  } catch {
    return { kind: 'unreachable' }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { kind: 'ok', result: body as CommandResult }
  if (res.status === 409) return { kind: 'conflict', conflict: body as CommandConflict }
  return { kind: 'refused', error: String(body?.error ?? `The server answered ${res.status}.`) }
}

/** Said when the parser could not be asked: no answer, a refusal or a server that is not there. */
export const CLAUDE_UNREACHABLE = "Couldn't reach Claude."

/** `POST /api/command/parse`: the sentence in, one proposed action out (R-CMD-1). Never rejects; `signal` cancels it. */
export async function parseCommandText(text: string, currentProjectId: string | undefined, signal?: AbortSignal): Promise<ParseResult> {
  try {
    const res = await fetch('/api/command/parse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, ...(currentProjectId && { currentProjectId }) }),
      signal,
    })
    if (res.ok) return (await res.json()) as ParseResult
  } catch {
    // Falls through to the same answer as a refusal.
  }
  return { result: 'unreachable', message: CLAUDE_UNREACHABLE }
}

/** `GET /api/machine`: what Command Center found on this computer (the sidebar's status lines). */
export async function fetchMachine(): Promise<MachineReport> {
  const res = await fetch('/api/machine')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `GET /api/host`: the background helper, for Settings → Machine (T20.02). */
export async function fetchHost(): Promise<HostInfo> {
  const res = await fetch('/api/host')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `GET /api/claude/costs?days=7`: what Command Center's own Claude calls cost over the last 7 days (Settings → Claude model). */
export async function fetchCosts(): Promise<CostSummary> {
  const res = await fetch('/api/claude/costs?days=7')
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `POST /api/machine/check`: runs the checks that can change without a restart again and answers the new report. */
export async function checkMachine(): Promise<MachineReport> {
  const res = await fetch('/api/machine/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return res.json()
}

/** `POST /api/calendar/refresh` (Home → Refresh calendar): resolves when the refresh is done, about 10 s. The meetings themselves arrive through the event stream; a failed refresh is a 200 with the reason in the cache. */
export async function refreshCalendar(): Promise<void> {
  const res = await fetch('/api/calendar/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
}

/** `POST /api/hooks/install` or `/remove` (Settings → Claude): the record the installer kept. A refusal is a `failed` record with its reason, not an error; throws only when the server did not answer. */
export async function changeHooks(action: 'install' | 'remove'): Promise<HooksRecord> {
  const res = await fetch(`/api/hooks/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (!res.ok) throw new Error(`The server answered ${res.status}`)
  return ((await res.json()) as { record: HooksRecord }).record
}

/** What `GET /api/projects/:id/claude-md` says: the folder, and the file's text (LF line breaks) with the mtime to send back on save. `readError` is why an existing file can't be edited. */
export interface ClaudeMdRead {
  exists: boolean
  folderMissing: boolean
  text?: string
  eol?: 'crlf' | 'lf'
  mtime?: number
  readError?: string
}

export async function fetchClaudeMd(projectId: string): Promise<ClaudeMdRead> {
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

/**
 * What `PUT /api/projects/:id/claude-md` answered, or why it didn't (`error` is written for Juan; `reason` is set when the
 * folder can't be used; `disk` is the file as it is now when it is not the one Juan opened).
 */
export type ClaudeMdWrite = { ok: true; mtime: number } | { ok: false; error: string; reason?: FolderReason; disk?: { text: string; mtime: number } }

async function putClaudeMd(projectId: string, payload: { text: string; expectMtime?: number }): Promise<ClaudeMdWrite> {
  let res: Response
  try {
    res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/claude-md`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { ok: true, mtime: Number(body?.mtime) }
  const disk = typeof body?.diskText === 'string' && typeof body?.mtime === 'number' ? { text: body.diskText, mtime: body.mtime } : undefined
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`), ...(isFolderReason(body?.reason) && { reason: body.reason }), ...(disk && { disk }) }
}

/** Creates the project's CLAUDE.md from the typed instructions; never replaces a file (409 with `disk` instead). Never rejects. */
export const createClaudeMd = (projectId: string, text: string): Promise<ClaudeMdWrite> => putClaudeMd(projectId, { text })

/** Saves over the CLAUDE.md Juan opened, unless its mtime is no longer `expectMtime` (409 with `disk`). Never rejects. */
export const overwriteClaudeMd = (projectId: string, text: string, expectMtime: number): Promise<ClaudeMdWrite> => putClaudeMd(projectId, { text, expectMtime })

/** `POST /api/open {target: 'folder'}` (R-OS-23): shows the project's folder in the file manager. `error` is written for Juan. Never rejects. */
export async function openProjectFolder(projectId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  let res: Response
  try {
    res = await fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target: 'folder', projectId }) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  if (res.ok) return { ok: true }
  const body = await res.json().catch(() => undefined)
  const code: unknown = body?.reason
  const reason = isFolderReason(code) ? FOLDER_REASON_TEXT[code] : undefined
  return { ok: false, error: reason ?? String(body?.error ?? `The server answered ${res.status}.`) }
}

/** What a `/api/notebook/*` call answered: `error` is written for Juan. Never rejects. */
export type NotebookCall = { ok: true } | { ok: false; error: string }

async function notebookCall(path: 'send' | 'undo-filed', payload: Record<string, string>): Promise<NotebookCall> {
  let res: Response
  try {
    res = await fetch(`/api/notebook/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  if (res.ok) return { ok: true }
  const body = await res.json().catch(() => undefined)
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`) }
}

/** `POST /api/notebook/send`: hands Juan's message to the Assistant. The reply and the filed notes arrive as store changes. */
export const sendToAssistant = (text: string): Promise<NotebookCall> => notebookCall('send', { text })

/** `POST /api/notebook/undo-filed`: takes a note the Assistant filed back out of the notebook. */
export const undoFiledNote = (entryId: string): Promise<NotebookCall> => notebookCall('undo-filed', { entryId })

/** What `POST /api/conversations/:taskId/*` answered: `status` 409 is "Claude is still replying" on a send; `error` is written for Juan. Never rejects. */
export type ConversationCall = { ok: true } | { ok: false; status?: number; error: string }

async function conversationCall(taskId: string, path: 'send' | 'open', payload: Record<string, string>): Promise<ConversationCall> {
  let res: Response
  try {
    res = await fetch(`/api/conversations/${encodeURIComponent(taskId)}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  if (res.ok) return { ok: true }
  const body = await res.json().catch(() => undefined)
  return { ok: false, status: res.status, error: String(body?.error ?? `The server answered ${res.status}.`) }
}

/** `POST /api/conversations/:taskId/send`: hands Juan's message to Claude. The reply arrives as a store change and a `replied` message. */
export const sendToConversation = (taskId: string, text: string): Promise<ConversationCall> => conversationCall(taskId, 'send', { text })

/** `POST /api/conversations/:taskId/open`: continues the conversation in a terminal, or opens a copy in the Claude desktop app. */
export const openConversation = (taskId: string, as: 'terminal' | 'app'): Promise<ConversationCall> => conversationCall(taskId, 'open', { as })

/** `GET /api/conversations/:taskId`: the conversation rebuilt from its transcript. Undefined when the server did not give one. */
export async function fetchConversation(taskId: string): Promise<{ messages: TaskChat['messages']; transcriptMissing: boolean } | undefined> {
  try {
    const res = await fetch(`/api/conversations/${encodeURIComponent(taskId)}`)
    if (!res.ok) return undefined
    const body = await res.json()
    return Array.isArray(body?.messages) ? { messages: body.messages, transcriptMissing: body.transcriptMissing === true } : undefined
  } catch {
    return undefined
  }
}

/** One line of a Claude session's conversation, as `GET /api/tasks/:id/transcript` has it. `i` is its place in the transcript. */
export interface TranscriptLine {
  i: number
  from: 'you' | 'claude' | 'tool'
  text: string
  at: number
}

export interface TranscriptPage {
  lines: TranscriptLine[]
  /** Pass as `before` for the page before this one; undefined when this page starts the conversation. */
  earlier?: number
  /** The task has a session whose transcript file is gone. */
  missing: boolean
}

/** `GET /api/tasks/:id/transcript`: the newest page, or the one before `before`. Undefined when the server did not give one. */
export async function fetchTranscript(taskId: string, before?: number): Promise<TranscriptPage | undefined> {
  try {
    const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/transcript${before === undefined ? '' : `?before=${before}`}`)
    if (!res.ok) return undefined
    const body = await res.json()
    return Array.isArray(body?.lines) ? { lines: body.lines, earlier: typeof body.earlier === 'number' ? body.earlier : undefined, missing: body.missing === true } : undefined
  } catch {
    return undefined
  }
}

/** What `POST /api/claude/retry` and `/stop` answered: `cut` is set when the prompt was shortened; `reason` is the part of `error` after "Couldn't start Claude: ". Never rejects. */
export type ClaudeCall = { ok: true; cut: boolean } | { ok: false; error: string; reason?: string }

async function claudeCall(path: 'retry' | 'stop', payload: Record<string, string>): Promise<ClaudeCall> {
  let res: Response
  try {
    res = await fetch(`/api/claude/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { ok: true, cut: body?.cut === true }
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`), ...(typeof body?.reason === 'string' && { reason: body.reason }) }
}

/** `POST /api/claude/stop`: ends a v1 background run that is still alive; the task goes to Waiting. */
export const stopRun = (taskId: string): Promise<ClaudeCall> => claudeCall('stop', { taskId })

/** `POST /api/claude/retry`: opens the link again for a launch that is still pending. */
export const retryInClaude = (taskId: string): Promise<ClaudeCall> => claudeCall('retry', { taskId })

/** What `POST /api/claude/resume` answered: the id of the app session the conversation continues in. Never rejects. */
export type ResumeCall = { ok: true; sessionId: string } | { ok: false; error: string }

/** `POST /api/claude/resume`: gives a v1 conversation whose run ended its app session, which Juan continues in chat. */
export async function resumeRun(taskId: string): Promise<ResumeCall> {
  let res: Response
  try {
    res = await fetch('/api/claude/resume', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ taskId }) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok && typeof body?.sessionId === 'string') return { ok: true, sessionId: body.sessionId }
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`) }
}

/** What `POST /api/open` answered for a task's session: `fellBack` is set when the app could not be opened and a terminal was. Never rejects. */
export type OpenCall = { ok: true; fellBack?: 'terminal' } | { ok: false; error: string }

/** `POST /api/open {target, taskId}`: shows a session in the Claude desktop app, imports a copy of it there, or resumes it in a terminal. */
export async function openSession(taskId: string, target: 'conversation' | 'copy' | 'terminal'): Promise<OpenCall> {
  let res: Response
  try {
    res = await fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target, taskId }) })
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { ok: true, ...(body?.fellBack === 'terminal' && { fellBack: 'terminal' as const }) }
  return { ok: false, error: String(body?.error ?? `The server answered ${res.status}.`) }
}
