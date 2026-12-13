/**
 * The commands a client sends to `POST /api/commands` (ADR-003, architecture §4.1). Each one names the
 * record it touches and what it expects to find: the old values of the fields it changes (patches),
 * `{status, order}` (moves) or the record's `rev` (lifecycle). When the expectation no longer holds the
 * server answers 409 with the current records, so a stale tab never overwrites newer data (R-DATA-3).
 */
import type { ClaudeSession, Priority, ProjectColor, Project, Settings, Status, Store, Task } from './model.ts'

/** The fields `task.patch` can change. `due: null` and `projectId: null` clear them. */
export interface TaskFields {
  title: string
  details: string
  due: string | null
  priority: Priority
  projectId: string | null
}

export type TaskCommand =
  /** `id` is an unused UUID the client made so it can show the task before the reply (ADR-012); the server makes one when it is missing. */
  | { type: 'task.create'; payload: { id?: string; title: string; details?: string; due?: string; priority?: Priority; projectId?: string } }
  | { type: 'task.patch'; payload: { id: string; set: Partial<TaskFields> }; expect: Partial<TaskFields> }
  /** Drag and the Move menu: `beforeId` is the task it lands directly above, `afterId` the one directly below. */
  | { type: 'task.place'; payload: { id: string; status: Status; beforeId?: string; afterId?: string }; expect: { status: Status; order: number } }
  /** A column change on its own (the drawer's Move to): the top of the new column. */
  | { type: 'task.move'; payload: { id: string; status: Status }; expect: { status: Status } }
  | { type: 'task.delete'; payload: { id: string }; expect: { rev: number } }
  | { type: 'task.undoDelete'; payload: { id: string } }
  | { type: 'pendingDelete.finalize'; payload: { id: string } }

/** The fields `project.patch` can change. */
export interface ProjectFields {
  name: string
  color: ProjectColor
  allowCommands: boolean
}

export type ProjectCommand =
  /** `folder` is checked and made canonical by the server before the command runs; `name` defaults to the folder's name, `color` to the least used. */
  | { type: 'project.create'; payload: { folder: string; name?: string; color?: ProjectColor; allowCommands?: boolean } }
  | { type: 'project.patch'; payload: { id: string; set: Partial<ProjectFields> }; expect: Partial<ProjectFields> }
  | { type: 'project.changeFolder'; payload: { id: string; folder: string }; expect: { rev: number } }
  | { type: 'project.archive'; payload: { id: string }; expect: { rev: number } }
  | { type: 'project.unarchive'; payload: { id: string }; expect: { rev: number } }
  | { type: 'project.undoArchive'; payload: { id: string }; expect: { rev: number } }
  | { type: 'project.delete'; payload: { id: string }; expect: { rev: number } }
  /** `id` is the `pendingDeleteId` the delete returned. */
  | { type: 'project.undoDelete'; payload: { id: string } }
  /** `accountId: null` makes the project follow the global default again (R-ACC-3). Only new sessions use it. */
  | { type: 'project.setAccount'; payload: { projectId: string; accountId: string | null } }

/** The fields `notebook.patchEntry` can change. */
export interface EntryFields {
  text: string
  clientId: string
}

export type NotebookCommand =
  | { type: 'notebook.clients.add'; payload: { name: string } }
  | { type: 'notebook.clients.rename'; payload: { id: string; name: string }; expect: { name: string } }
  | { type: 'notebook.clients.remove'; payload: { id: string } }
  | { type: 'notebook.clients.undoRemove'; payload: { id: string } }
  | { type: 'notebook.patchEntry'; payload: { id: string; set: Partial<EntryFields> }; expect: Partial<EntryFields> }
  | { type: 'notebook.deleteEntry'; payload: { id: string } }
  /** `id` is the `pendingDeleteId` the delete returned. */
  | { type: 'notebook.undoDeleteEntry'; payload: { id: string } }
  /** `text` sets the Assistant's instructions; `reset` empties them, which means the default. */
  | { type: 'notebook.instructions'; payload: { text: string } | { reset: true }; expect: { instructions: string } }

export type SettingsCommand =
  | { type: 'settings.patch'; payload: { set: Partial<Settings> }; expect: Partial<Settings> }
  | { type: 'meta.closeHooksNotice'; payload: Record<string, never> }
  /** `projectId: null` forgets it. */
  | { type: 'meta.setLastProject'; payload: { projectId: string | null } }
  /** `accountId: null` goes back to System default (R-ACC-3). */
  | { type: 'settings.setDefaultAccount'; payload: { accountId: string | null } }

/** Finalizes a pending delete of any kind: the Undo toast closed. */
export type PendingDeleteCommand = { type: 'pendingDelete.finalize'; payload: { id: string } }

/** The fields `session.patch` can change. */
export interface SessionFields {
  title: string
  view: ClaudeSession['view']
  permissionMode: ClaudeSession['permissionMode']
  model: string | null
}

export type SessionCommand =
  /** `id` is an unused id the caller made; the server makes one when it is missing. `claudeSessionId` is chosen here, by us, and defaults to a new UUID. */
  | {
      type: 'session.create'
      payload: { id?: string; owner: ClaudeSession['owner']; cwd: string; title: string; claudeSessionId?: string; view?: ClaudeSession['view']; permissionMode?: ClaudeSession['permissionMode']; model?: string; readOnly?: boolean }
    }
  | { type: 'session.patch'; payload: { id: string; set: Partial<SessionFields> }; expect: Partial<SessionFields> }
  /** A project or general session only: a task's session goes with its task. Makes a pending delete (`pendingDeleteId`). */
  | { type: 'session.delete'; payload: { id: string }; expect: { rev: number } }
  /** `id` is the pending delete's id. */
  | { type: 'session.undoDelete'; payload: { id: string } }

export type Command = TaskCommand | ProjectCommand | NotebookCommand | SettingsCommand | PendingDeleteCommand | SessionCommand

export type CommandType = Command['type']

/** Every top-level field of the store except the three record lists, as `StoreChange` carries them. */
export type StoreFields = Partial<Omit<Store, 'projects' | 'tasks' | 'sessions'>>

/** 200: the records the command added or changed, at their new revs. */
export interface CommandResult {
  rev: number
  changed: Task[]
  projects: Project[]
  sessions: ClaudeSession[]
  /** Notebooks, settings, meta, deletedFolders and pendingDeletes, when the command changed them. */
  fields: StoreFields
  /** The pending delete a delete made, for its Undo toast and `finalize`. */
  pendingDeleteId?: string
  /** Archive and delete: why a background run of the project could not be stopped, one entry per run. The command itself was kept. */
  stopFailures?: string[]
}

/** 409: the records as they are now; empty when the record is gone. */
export interface CommandConflict {
  current: Task[]
  projects?: Project[]
  sessions?: ClaudeSession[]
  fields?: StoreFields
}

/** The reason a title is refused (product/flows/add-task.md). */
export const TITLE_REQUIRED = 'Give the task a title.'

export const TITLE_MAX = 200
