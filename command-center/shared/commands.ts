/**
 * The commands a client sends to `POST /api/commands` (ADR-003, architecture §4.1). Each one names the
 * record it touches and what it expects to find: the old values of the fields it changes (patches),
 * `{status, order}` (moves) or the record's `rev` (lifecycle). When the expectation no longer holds the
 * server answers 409 with the current records, so a stale tab never overwrites newer data (R-DATA-3).
 */
import type { Priority, Status, Task } from './model.ts'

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

export type Command = TaskCommand

export type CommandType = Command['type']

/** 200: the records the command added or changed, at their new revs. */
export interface CommandResult {
  rev: number
  changed: Task[]
  /** The pending delete `task.delete` made, for its Undo toast and `finalize`. */
  pendingDeleteId?: string
}

/** 409: the records as they are now; empty when the record is gone. */
export interface CommandConflict {
  current: Task[]
}

/** The reason a title is refused (product/flows/add-task.md). */
export const TITLE_REQUIRED = 'Give the task a title.'

export const TITLE_MAX = 200
