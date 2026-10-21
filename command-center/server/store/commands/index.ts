/**
 * `POST /api/commands` (ADR-003, architecture §4.1): `{type, payload, expect}` runs one command inside
 * `store.apply`. 200 `{rev, changed}` names the records it added or changed; 409 `{current}` returns the
 * records as they are now when an expectation no longer holds; 400 `{error}` gives the reason.
 */
import type { CommandConflict, CommandResult, CommandType } from '../../../shared/commands.ts'
import type { Task } from '../../../shared/model.ts'
import type { Store } from '../store.ts'
import { Conflict, Refused } from './errors.ts'
import { createTask, deleteTask, finalizePendingDelete, moveTask, patchTask, placeTask, undoDeleteTask } from './tasks.ts'
import type { Input, TaskHandler } from './tasks.ts'

const HANDLERS: Record<CommandType, TaskHandler> = {
  'task.create': createTask,
  'task.patch': patchTask,
  'task.place': placeTask,
  'task.move': moveTask,
  'task.delete': deleteTask,
  'task.undoDelete': undoDeleteTask,
  'pendingDelete.finalize': finalizePendingDelete,
}

export type CommandOutcome = { status: 200; body: CommandResult } | { status: 409; body: CommandConflict } | { status: 400; body: { error: string } }

const isInput = (value: unknown): value is Input => typeof value === 'object' && value !== null && !Array.isArray(value)

const refuse = (error: string): CommandOutcome => ({ status: 400, body: { error } })

export function runCommand(store: Store, body: unknown, now = Date.now()): CommandOutcome {
  if (!isInput(body) || typeof body.type !== 'string' || !Object.hasOwn(HANDLERS, body.type)) return refuse("Command Center doesn't know that command.")
  if (!isInput(body.payload) || (body.expect !== undefined && !isInput(body.expect))) return refuse('The command is missing its details.')
  const { payload } = body
  const expect = body.expect ?? {}
  const handler = HANDLERS[body.type as CommandType]
  let changed: Task[] = []
  const unsubscribe = store.subscribe((change) => {
    if (change.type === 'changes') changed = change.tasks
  })
  try {
    const applied = store.apply((draft) => handler(draft, payload, expect, now))
    return { status: 200, body: { rev: store.rev(), changed, ...applied } }
  } catch (e) {
    if (e instanceof Conflict) return { status: 409, body: { current: e.current } }
    if (e instanceof Refused) return refuse(e.message)
    throw e
  } finally {
    unsubscribe()
  }
}
