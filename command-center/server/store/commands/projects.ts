/**
 * Project commands and the pending-delete lifecycle (architecture §4.1). Like the task commands they
 * run on the draft, check what the client expected first, and throw `Conflict` or `Refused`.
 * Archived projects are read-only: only unarchive (and its Undo) works on one. A project delete keeps
 * the project and its tasks in a pending delete until Undo or finalize; its folder joins
 * `deletedFolders` at finalize (R-PROJ-3).
 */
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { ProjectFields } from '../../../shared/commands.ts'
import type { PendingDelete, Project, Store } from '../../../shared/model.ts'
import { PROJECT_NAME_MAX, isProjectColor, leastUsedColor } from '../../../shared/projects.ts'
import { sameFolder } from '../../host/folders.ts'
import { Conflict, Refused } from './errors.ts'
import { accountChoice, idOf, isText, setOf } from './input.ts'
import type { Handler, Input } from './input.ts'

const FIELDS: readonly string[] = ['name', 'color', 'allowCommands'] satisfies (keyof ProjectFields)[]

function name(value: unknown): string {
  const text = isText(value) ? value.trim() : ''
  if (!text || text.length > PROJECT_NAME_MAX) throw new Refused(`Give the project a name of up to ${PROJECT_NAME_MAX} characters.`)
  return text
}

function color(value: unknown) {
  if (!isProjectColor(value)) throw new Refused('Pick one of the six colours.')
  return value
}

function allowCommands(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Refused('Background runs must be on or off.')
  return value
}

function folderOf(value: unknown): string {
  if (!isText(value) || !value) throw new Refused('The command needs a folder.')
  return value
}

/** The project, or a 409 with nothing in it when it is gone (deleted in another tab). */
function findProject(draft: Store, payload: Input): Project {
  const id = idOf(payload)
  const project = draft.projects.find((p) => p.id === id)
  if (!project) throw new Conflict([], { projects: [] })
  return project
}

/** The project to change: archived projects are read-only. */
function activeProject(draft: Store, payload: Input): Project {
  const project = findProject(draft, payload)
  if (project.closedAt !== undefined) throw new Refused(`${project.name} is archived. Unarchive it first.`)
  return project
}

function expectRev(expect: Input, project: Project) {
  if (typeof expect.rev !== 'number') throw new Refused("The change didn't say which version it expected.")
  if (expect.rev !== project.rev) throw new Conflict([], { projects: [project] })
}

/** Refuses a folder another project uses, archived ones included (R-PROJ-3, Q-030). */
function assertFolderFree(draft: Store, folder: string, self?: Project) {
  const other = draft.projects.find((p) => p !== self && sameFolder(p.folder, folder))
  if (!other) return
  throw new Refused(other.closedAt === undefined ? `${other.name} already uses this folder.` : `${other.name} is archived. Unarchive it instead?`)
}

/** Invariant: `deletedFolders` never lists a folder a live project (active or archived) uses. */
const forgetFolder = (draft: Store, folder: string) => {
  draft.deletedFolders = draft.deletedFolders.filter((f) => !sameFolder(f, folder))
}

export const createProject: Handler = (draft, payload, _expect, now) => {
  const folder = folderOf(payload.folder)
  assertFolderFree(draft, folder)
  const project: Project = {
    id: randomUUID(),
    name: name(payload.name ?? path.basename(folder).slice(0, PROJECT_NAME_MAX)),
    color: payload.color === undefined ? leastUsedColor(draft.projects) : color(payload.color),
    folder,
    createdAt: now,
    ...(payload.allowCommands !== undefined && { allowCommands: allowCommands(payload.allowCommands) }),
    rev: 0,
  }
  forgetFolder(draft, folder)
  draft.projects.push(project)
}

export const patchProject: Handler = (draft, payload, expect) => {
  const project = activeProject(draft, payload)
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !FIELDS.includes(f))) throw new Refused("That field can't be changed.")
  if (fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  const current: Record<string, unknown> = { name: project.name, color: project.color, allowCommands: project.allowCommands === true }
  if (fields.some((f) => expect[f] !== current[f])) throw new Conflict([], { projects: [project] })

  if (Object.hasOwn(changes, 'name')) project.name = name(changes.name)
  if (Object.hasOwn(changes, 'color')) project.color = color(changes.color)
  if (Object.hasOwn(changes, 'allowCommands')) project.allowCommands = allowCommands(changes.allowCommands)
}

/** R-ACC-3: the account a project's new sessions run on; `null` follows the global default. Sessions that exist keep theirs (R-ACC-4). */
export const setProjectAccount: Handler = (draft, payload) => {
  const project = draft.projects.find((p) => p.id === payload.projectId)
  if (!project) throw new Refused('That project no longer exists.')
  if (project.closedAt !== undefined) throw new Refused(`${project.name} is archived. Unarchive it first.`)
  const accountId = accountChoice(draft, payload.accountId)
  if (accountId === null) delete project.accountId
  else project.accountId = accountId
}

/** Linked conversations keep their old folder: tasks and sessions are not touched (Q-030). */
export const changeProjectFolder: Handler = (draft, payload, expect) => {
  const project = activeProject(draft, payload)
  expectRev(expect, project)
  const folder = folderOf(payload.folder)
  if (draft.tasks.some((t) => t.projectId === project.id && (t.status === 'progress' || t.status === 'waiting'))) {
    throw new Refused("The folder can't change while a task is In progress or Waiting. Their conversations resume in the old folder.")
  }
  assertFolderFree(draft, folder, project)
  forgetFolder(draft, folder)
  project.folder = folder
}

export const archiveProject: Handler = (draft, payload, expect, now) => {
  const project = findProject(draft, payload)
  expectRev(expect, project)
  if (project.closedAt !== undefined) throw new Refused(`${project.name} is already archived.`)
  project.closedAt = now
  return { project: { event: 'archive', id: project.id } }
}

/** Unarchive and the Undo of an archive do the same: clear `closedAt`. */
export const unarchiveProject: Handler = (draft, payload, expect) => {
  const project = findProject(draft, payload)
  expectRev(expect, project)
  if (project.closedAt === undefined) throw new Refused(`${project.name} isn't archived.`)
  delete project.closedAt
}

export const deleteProject: Handler = (draft, payload, expect, now) => {
  const project = activeProject(draft, payload)
  expectRev(expect, project)
  const taskIds = new Set(draft.tasks.filter((t) => t.projectId === project.id).map((t) => t.id))
  const sessions = draft.sessions.filter((s) => (s.owner.kind === 'project' && s.owner.projectId === project.id) || (s.owner.kind === 'task' && taskIds.has(s.owner.taskId)))
  const pending: PendingDelete = {
    id: randomUUID(),
    kind: 'project',
    recordId: project.id,
    at: now,
    project,
    tasks: draft.tasks.filter((t) => t.projectId === project.id),
    ...(sessions.length && { sessions }),
  }
  draft.projects = draft.projects.filter((p) => p !== project)
  draft.tasks = draft.tasks.filter((t) => t.projectId !== project.id)
  draft.sessions = draft.sessions.filter((s) => !sessions.includes(s))
  draft.pendingDeletes.push(pending)
  return { pendingDeleteId: pending.id, project: { event: 'delete', id: project.id } }
}

/** Puts the project and its tasks back as they were, one rev past the deleted ones. */
export const undoDeleteProject: Handler = (draft, payload) => {
  const id = idOf(payload)
  const pending = draft.pendingDeletes.find((d) => d.id === id && d.kind === 'project' && d.project)
  if (!pending?.project) throw new Conflict([], { projects: [] })
  const { project, tasks = [], sessions = [] } = pending
  if (draft.projects.some((p) => sameFolder(p.folder, project.folder))) throw new Refused('Another project uses this folder now.')
  draft.pendingDeletes = draft.pendingDeletes.filter((d) => d !== pending)
  draft.projects.push({ ...project, rev: project.rev + 1 })
  forgetFolder(draft, project.folder)
  draft.tasks.push(...tasks.map((t) => ({ ...t, rev: t.rev + 1 })))
  draft.sessions.push(...sessions.map((s) => ({ ...s, rev: s.rev + 1 })))
}

/** The Undo toast closed: the delete is final, and a deleted project's folder is never re-imported (R-PROJ-3). */
export const finalizePendingDelete: Handler = (draft, payload) => {
  const id = idOf(payload)
  const pending = draft.pendingDeletes.find((d) => d.id === id)
  if (!pending) throw new Conflict([])
  draft.pendingDeletes = draft.pendingDeletes.filter((d) => d !== pending)
  const folder = pending.project?.folder
  // Invariant: deletedFolders never lists a folder a live project uses.
  const inUse = folder !== undefined && draft.projects.some((p) => sameFolder(p.folder, folder))
  if (folder !== undefined && !inUse && !draft.deletedFolders.some((f) => sameFolder(f, folder))) draft.deletedFolders.push(folder)
}
