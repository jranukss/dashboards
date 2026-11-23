/**
 * Sending commands (ADR-003, ADR-012). `send` shows the change right away when it can (predict.ts), posts
 * it to `/api/commands`, then keeps the server's answer: the changed records on success, the current ones
 * on a 409 (R-DATA-3), and nothing on a refusal or when the server is not there, which also undoes what
 * was shown. The toast system listens to `onConflict` and `onUnreachable` (T04.02).
 */
import type { Command, CommandConflict } from '../../shared/commands.ts'
import { postCommand } from './api.ts'
import type { CommandReply } from './api.ts'
import { cache } from './cache.ts'
import type { Records } from './cache.ts'
import { predict } from './predict.ts'

export interface ConflictEvent {
  command: Command
  /** The records as they are now, already adopted by the cache. */
  conflict: CommandConflict
}

export interface UnreachableEvent {
  command: Command
}

const conflictListeners = new Set<(event: ConflictEvent) => void>()
const unreachableListeners = new Set<(event: UnreachableEvent) => void>()

/** Another tab (or Claude) changed what this command expected: its change was not made, and the newer value is shown. */
export function onConflict(listener: (event: ConflictEvent) => void) {
  conflictListeners.add(listener)
  return () => void conflictListeners.delete(listener)
}

/** The server did not answer: the change was not made. */
export function onUnreachable(listener: (event: UnreachableEvent) => void) {
  unreachableListeners.add(listener)
  return () => void unreachableListeners.delete(listener)
}

/** What the server says about the records after a command that removes one; the reply lists only what was added or changed. */
function removed(command: Command): Pick<Records, 'deletedTasks' | 'deletedProjects' | 'deletedSessions'> {
  if (command.type === 'task.delete') return { deletedTasks: [command.payload.id] }
  if (command.type === 'project.delete') return { deletedProjects: [command.payload.id] }
  if (command.type === 'session.delete') return { deletedSessions: [command.payload.id] }
  return {}
}

/**
 * Runs a command. `task.create` gets an id here when it has none, so the task can be shown before the
 * reply. `keepalive` is for a change made as the page unloads. Resolves with the server's answer; it never rejects.
 */
export async function send(command: Command, options?: { keepalive?: boolean }): Promise<CommandReply> {
  const sent: Command = command.type === 'task.create' && !command.payload.id ? { ...command, payload: { ...command.payload, id: crypto.randomUUID() } } : command
  const op = predict(sent, Date.now())
  const handle = op && cache.addOp(op)
  const reply = await postCommand(sent, cache.connId(), options?.keepalive)
  switch (reply.kind) {
    case 'ok': {
      const { changed, projects, sessions, fields } = reply.result
      cache.settle(handle, { tasks: changed, projects, sessions, fields, ...removed(sent) })
      break
    }
    case 'conflict': {
      const { current, projects, sessions, fields } = reply.conflict
      cache.settle(handle, { tasks: current, projects, sessions, fields })
      // Nothing came back: the record is gone, or was never ours. The state says which.
      if (!current.length && !projects?.length && !sessions?.length) void cache.refetch()
      conflictListeners.forEach((listener) => listener({ command: sent, conflict: reply.conflict }))
      break
    }
    case 'unreachable':
      cache.settle(handle)
      unreachableListeners.forEach((listener) => listener({ command: sent }))
      break
    case 'refused':
      cache.settle(handle)
      break
  }
  return reply
}
