/**
 * Claude session commands (v2 architecture §4, ADR-016). Like the task commands they run on the draft,
 * check what the caller expected first, and throw `Conflict` (409, with the record as it is now) or
 * `Refused` (400). The records are made here; running them is the session manager's job (T15.04).
 */
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { resolveAccount } from '../../../shared/accounts.ts'
import type { SessionFields } from '../../../shared/commands.ts'
import type { ClaudeSession, PendingDelete, Store } from '../../../shared/model.ts'
import { Conflict, Refused } from './errors.ts'
import { idOf, isInput, isText, setOf } from './input.ts'
import type { Handler } from './input.ts'
import { patchTask } from './tasks.ts'

const FIELDS: readonly string[] = ['title', 'view', 'permissionMode', 'model'] satisfies (keyof SessionFields)[]
const VIEWS: readonly unknown[] = ['chat', 'terminal'] satisfies ClaudeSession['view'][]
const MODES: readonly unknown[] = ['default', 'acceptEdits', 'auto', 'plan'] satisfies ClaudeSession['permissionMode'][]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TITLE_MAX = 200
const ID_MAX = 100

function title(value: unknown): string {
  const text = isText(value) ? value.trim() : ''
  if (!text || text.length > TITLE_MAX) throw new Refused(`Give the session a title of up to ${TITLE_MAX} characters.`)
  return text
}

function view(value: unknown): ClaudeSession['view'] {
  if (!VIEWS.includes(value)) throw new Refused('Pick the chat or the terminal view.')
  return value as ClaudeSession['view']
}

function permissionMode(value: unknown): ClaudeSession['permissionMode'] {
  if (!MODES.includes(value)) throw new Refused('Pick a permission mode: Ask, Accept edits, Auto or Plan.')
  return value as ClaudeSession['permissionMode']
}

/** A model name, or undefined for the default. */
function model(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (!isText(value) || !value.trim() || value.length > 100) throw new Refused('That model name is not valid.')
  return value.trim()
}

/** The folder is resolved against the disk by the caller (T15.07); here it only has to be a full path. */
function cwd(value: unknown): string {
  if (!isText(value) || !path.isAbsolute(value)) throw new Refused('A session needs the full path of a folder.')
  return value
}

/** The owner as a clean record: the task or project must exist, and an archived project is read-only. */
function owner(draft: Store, value: unknown): ClaudeSession['owner'] {
  if (!isInput(value)) throw new Refused('A session needs an owner.')
  if (value.kind === 'general') return { kind: 'general' }
  if (value.kind === 'task') {
    const task = draft.tasks.find((t) => t.id === value.taskId)
    if (!task) throw new Refused('That task no longer exists.')
    const project = task.projectId === undefined ? undefined : draft.projects.find((p) => p.id === task.projectId)
    if (project?.closedAt !== undefined) throw new Refused(`${project.name} is archived. Unarchive it to start a session.`)
    return { kind: 'task', taskId: task.id }
  }
  if (value.kind === 'project') {
    const project = draft.projects.find((p) => p.id === value.projectId)
    if (!project) throw new Refused('That project no longer exists.')
    if (project.closedAt !== undefined) throw new Refused(`${project.name} is archived. Unarchive it to start a session.`)
    return { kind: 'project', projectId: project.id }
  }
  throw new Refused('A session belongs to a task, a project or nothing.')
}

/**
 * R-ACC-4: the account the session is made on, from its project (a task's session follows the task's project, TQ-028 = A) or the global
 * default for a general one. It is written once; a signed-out account is recorded as it is, and the launch refuses it (T21.03).
 */
function accountOf(draft: Store, owner: ClaudeSession['owner']): string {
  const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? draft.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
  const project = projectId === undefined ? undefined : draft.projects.find((p) => p.id === projectId)
  return resolveAccount({ project, settings: draft.settings }).accountId
}

function newId(draft: Store, value: unknown): string {
  if (value === undefined) return randomUUID()
  if (!isText(value) || !value || value.length > ID_MAX) throw new Refused('A new session id must be text.')
  const held = draft.sessions.some((s) => s.id === value) || draft.pendingDeletes.some((d) => d.sessions?.some((s) => s.id === value))
  if (held) throw new Refused('That session id is already in use.')
  return value
}

function claudeSessionId(draft: Store, value: unknown): string {
  if (value === undefined) return randomUUID()
  if (!isText(value) || !UUID.test(value)) throw new Refused('A Claude session id must be a UUID.')
  if (draft.sessions.some((s) => s.claudeSessionId === value)) throw new Refused('Another session already uses that Claude session.')
  return value
}

/** The session, or a 409 with no records when it is gone (deleted in another tab). */
function findSession(draft: Store, id: string): ClaudeSession {
  const session = draft.sessions.find((s) => s.id === id)
  if (!session) throw new Conflict([], { sessions: [] })
  return session
}

export const createSession: Handler = (draft, payload, _expect, now) => {
  if (payload.readOnly !== undefined && typeof payload.readOnly !== 'boolean') throw new Refused('Read-only must be on or off.')
  const modelName = model(payload.model)
  const sessionOwner = owner(draft, payload.owner)
  const session: ClaudeSession = {
    id: newId(draft, payload.id),
    claudeSessionId: claudeSessionId(draft, payload.claudeSessionId),
    accountId: accountOf(draft, sessionOwner),
    owner: sessionOwner,
    cwd: cwd(payload.cwd),
    title: title(payload.title),
    view: payload.view === undefined ? 'chat' : view(payload.view),
    permissionMode: payload.permissionMode === undefined ? 'acceptEdits' : permissionMode(payload.permissionMode),
    ...(modelName !== undefined && { model: modelName }),
    ...(payload.readOnly !== undefined && { readOnly: payload.readOnly }),
    state: 'idle',
    createdAt: now,
    updatedAt: now,
    rev: 0,
  }
  draft.sessions.push(session)
}

export const patchSession: Handler = (draft, payload, expect, now) => {
  const session = findSession(draft, idOf(payload))
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !FIELDS.includes(f))) throw new Refused("That field can't be changed.")
  if (fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  if (fields.some((f) => (expect[f] ?? null) !== (session[f as keyof SessionFields] ?? null))) throw new Conflict([], { sessions: [session] })

  if (Object.hasOwn(changes, 'title')) {
    session.title = title(changes.title)
    // A task and its session have one name (sessions.md rule 29): renaming the session renames the task.
    const { owner } = session
    const task = owner.kind === 'task' ? draft.tasks.find((t) => t.id === owner.taskId) : undefined
    if (task) patchTask(draft, { id: task.id, set: { title: session.title } }, { title: task.title }, now)
  }
  if (Object.hasOwn(changes, 'view')) session.view = view(changes.view)
  if (Object.hasOwn(changes, 'permissionMode')) session.permissionMode = permissionMode(changes.permissionMode)
  if (Object.hasOwn(changes, 'model')) {
    const modelName = model(changes.model)
    if (modelName === undefined) delete session.model
    else session.model = modelName
  }
  session.updatedAt = now
}

/** Takes the session out of the list into a pending delete that Undo restores (Q-061 A, assumed). A task's session goes with its task (T15.08). */
export const deleteSession: Handler = (draft, payload, expect, now) => {
  const session = findSession(draft, idOf(payload))
  if (session.owner.kind === 'task') throw new Refused('Delete the task to delete its session.')
  if (typeof expect.rev !== 'number') throw new Refused("The delete didn't say which version it expected.")
  if (expect.rev !== session.rev) throw new Conflict([], { sessions: [session] })
  const pending: PendingDelete = { id: randomUUID(), kind: 'session', recordId: session.id, at: now, sessions: [session] }
  draft.sessions = draft.sessions.filter((s) => s !== session)
  draft.pendingDeletes.push(pending)
  return { pendingDeleteId: pending.id }
}

/** Puts the session back as it was, one rev past the deleted one; a 409 with no records once the delete was finalized. Refused when its project was deleted meanwhile. */
export const undoDeleteSession: Handler = (draft, payload) => {
  const id = idOf(payload)
  const pending = draft.pendingDeletes.find((d) => d.id === id && d.kind === 'session' && d.sessions?.length)
  if (!pending) throw new Conflict([])
  const session = pending.sessions![0]!
  const { owner } = session
  if (owner.kind === 'project' && !draft.projects.some((p) => p.id === owner.projectId)) throw new Refused('That project no longer exists.')
  draft.pendingDeletes = draft.pendingDeletes.filter((d) => d !== pending)
  draft.sessions.push({ ...session, rev: session.rev + 1 })
}
