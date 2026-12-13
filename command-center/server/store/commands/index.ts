/**
 * `POST /api/commands` (ADR-003, architecture §4.1): `{type, payload, expect}` runs one command inside
 * `store.apply`. 200 `{rev, changed, projects, fields}` names the records it added or changed; 409
 * `{current, projects?, fields?}` returns the records as they are now when an expectation no longer
 * holds; 400 `{error}` gives the reason.
 */
import type { CommandConflict, CommandResult, CommandType, StoreFields } from '../../../shared/commands.ts'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { notProjectKind, resolveFolder } from '../../host/folders.ts'
import type { FolderReason } from '../../host/folders.ts'
import type { Store } from '../store.ts'
import { Conflict, Refused } from './errors.ts'
import { isInput } from './input.ts'
import type { Handler } from './input.ts'
import { addClient, deleteEntry, patchEntry, removeClient, renameClient, setInstructions, undoDeleteEntry, undoRemoveClient } from './notebook.ts'
import { archiveProject, changeProjectFolder, createProject, deleteProject, finalizePendingDelete, patchProject, setProjectAccount, undoDeleteProject, unarchiveProject } from './projects.ts'
import { createSession, deleteSession, patchSession, undoDeleteSession } from './sessions.ts'
import { closeHooksNotice, patchSettings, setDefaultAccount, setLastProject } from './settings.ts'
import { createTask, deleteTask, moveTask, patchTask, placeTask, undoDeleteTask } from './tasks.ts'

const HANDLERS: Record<CommandType, Handler> = {
  'task.create': createTask,
  'task.patch': patchTask,
  'task.place': placeTask,
  'task.move': moveTask,
  'task.delete': deleteTask,
  'task.undoDelete': undoDeleteTask,
  'project.create': createProject,
  'project.patch': patchProject,
  'project.changeFolder': changeProjectFolder,
  'project.archive': archiveProject,
  'project.unarchive': unarchiveProject,
  'project.undoArchive': unarchiveProject,
  'project.delete': deleteProject,
  'project.undoDelete': undoDeleteProject,
  'project.setAccount': setProjectAccount,
  'notebook.clients.add': addClient,
  'notebook.clients.rename': renameClient,
  'notebook.clients.remove': removeClient,
  'notebook.clients.undoRemove': undoRemoveClient,
  'notebook.patchEntry': patchEntry,
  'notebook.deleteEntry': deleteEntry,
  'notebook.undoDeleteEntry': undoDeleteEntry,
  'notebook.instructions': setInstructions,
  'settings.patch': patchSettings,
  'meta.closeHooksNotice': closeHooksNotice,
  'meta.setLastProject': setLastProject,
  'settings.setDefaultAccount': setDefaultAccount,
  'pendingDelete.finalize': finalizePendingDelete,
  'session.create': createSession,
  'session.patch': patchSession,
  'session.delete': deleteSession,
  'session.undoDelete': undoDeleteSession,
}

/** What happens beyond the data when a project is archived or deleted, or a task is deleted. Stopping runs and sessions fills these in (T07.09, T15.08). */
export interface ProjectHooks {
  /** Resolves with the reason of each run that could not be stopped; the command's answer carries them. */
  onArchive(projectId: string): Promise<string[]> | void
  onDelete(projectId: string): Promise<string[]> | void
  /** The task is in its pending delete by now. */
  onDeleteTask?(taskId: string): Promise<string[]> | void
}

export const NO_HOOKS: ProjectHooks = { onArchive: () => undefined, onDelete: () => undefined }

export type CommandOutcome = { status: 200; body: CommandResult; stops?: Promise<string[]> } | { status: 409; body: CommandConflict } | { status: 400; body: { error: string } }

const refuse = (error: string): CommandOutcome => ({ status: 400, body: { error } })

const FOLDER_COMMANDS: readonly string[] = ['project.create', 'project.changeFolder'] satisfies CommandType[]

const FOLDER_REASON: Record<FolderReason, string> = {
  'not-absolute': 'Type the full path of a folder, like C:\\work\\app.',
  missing: 'That folder is not on this machine any more.',
  'not-folder': 'That is not a folder.',
  'cant-enter': "Command Center can't enter that folder.",
}

/**
 * The folder of a project command, checked and made canonical (R-OS-10, R-OS-11, R-RUN-6), or the
 * refusal. Handlers run synchronously on the store, so this runs before them. `excluded` are the
 * app's own data folders, which are never projects (R-PROJ-2).
 */
export async function resolveFolders(body: unknown, excluded: readonly string[]): Promise<{ body: unknown } | CommandOutcome> {
  if (!isInput(body) || typeof body.type !== 'string' || !FOLDER_COMMANDS.includes(body.type) || !isInput(body.payload)) return { body }
  const folder = await resolveFolder(body.payload.folder)
  if (!folder.ok) return refuse(FOLDER_REASON[folder.reason])
  const kind = notProjectKind(folder.path, excluded)
  if (kind) return refuse(`Pick a project folder, not ${kind === 'home' ? 'your home folder' : 'a temporary folder'}.`)
  return { body: { ...body, payload: { ...body.payload, folder: folder.path } } }
}

/**
 * `connId` is the event stream connection the command came from; a delete it makes is finalized when
 * that connection closes (T02.06).
 */
export function runCommand(store: Store, body: unknown, now = Date.now(), hooks: ProjectHooks = NO_HOOKS, connId?: string): CommandOutcome {
  if (!isInput(body) || typeof body.type !== 'string' || !Object.hasOwn(HANDLERS, body.type)) return refuse("Command Center doesn't know that command.")
  if (!isInput(body.payload) || (body.expect !== undefined && !isInput(body.expect))) return refuse('The command is missing its details.')
  const { payload } = body
  const expect = body.expect ?? {}
  const handler = HANDLERS[body.type as CommandType]
  let changed: Task[] = []
  let projects: Project[] = []
  let sessions: ClaudeSession[] = []
  let fields: StoreFields = {}
  const unsubscribe = store.subscribe((change) => {
    if (change.type !== 'changes') return
    changed = change.tasks
    projects = change.projects
    sessions = change.sessions
    fields = change.fields
  })
  try {
    const { project, task, ...applied } =
      store.apply((draft) => {
        const result = handler(draft, payload, expect, now)
        if (connId && result?.pendingDeleteId) draft.pendingDeletes.find((d) => d.id === result.pendingDeleteId)!.connId = connId
        return result
      }) ?? {}
    // After the change is kept, so a hook never sees a command that was then refused.
    const stops = project?.event === 'archive' ? hooks.onArchive(project.id) : project?.event === 'delete' ? hooks.onDelete(project.id) : task?.event === 'delete' ? hooks.onDeleteTask?.(task.id) : undefined
    return { status: 200, body: { rev: store.rev(), changed, projects, sessions, fields, ...applied }, ...(stops && { stops }) }
  } catch (e) {
    if (e instanceof Conflict) return { status: 409, body: { current: e.current, ...(e.projects && { projects: e.projects }), ...(e.sessions && { sessions: e.sessions }), ...(e.fields && { fields: e.fields }) } }
    if (e instanceof Refused) return refuse(e.message)
    throw e
  } finally {
    unsubscribe()
  }
}
