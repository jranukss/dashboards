/**
 * What the page shows for a command before the server answers (ADR-012): the same change the server
 * will make, worked out from the cache. Only the commands whose result is certain are predicted; the
 * rest (a task changing project, an archive, the notebook) wait for the reply. The server's answer
 * always replaces the prediction, so a small difference (History, `updatedAt`) never sticks.
 */
import type { Command } from '../../shared/commands.ts'
import type { Status, Task } from '../../shared/model.ts'
import { bottomOf, orderBetween, topOf } from '../../shared/order.ts'
import { lanesFor } from '../../shared/status.ts'
import { cache } from './cache.ts'
import type { Op } from './cache.ts'

/** Every task of a board lane, top to bottom, older Done ones included, without `except`. */
const column = (projectId: string | undefined, status: Status, except?: string) =>
  cache.lane(projectId === undefined ? 'general' : { projectId }, status, true).filter((t) => t.id !== except)

const withStatus = (task: Task, status: Status, order: number, now: number): Task => {
  const { doneAt: _doneAt, ...rest } = task
  return { ...rest, status, order, updatedAt: now, ...(status === 'done' && { doneAt: now }) }
}

/** The local copy of the command, or undefined when it has none. `now` stamps new and changed records. */
export function predict(command: Command, now: number): Op | undefined {
  switch (command.type) {
    case 'task.create': {
      const { id, title, details = '', priority = 'none', due, projectId } = command.payload
      if (!id || !title.trim()) return
      const order = bottomOf(column(projectId, 'pending').map((t) => t.order))
      const created: Task = {
        id,
        ...(projectId !== undefined && { projectId }),
        title: title.trim(),
        details,
        status: 'pending',
        priority,
        ...(due !== undefined && { due }),
        order,
        createdAt: now,
        updatedAt: now,
        history: [{ at: now, status: 'pending', text: 'Created' }],
        rev: 0,
      }
      return { kind: 'task', id, apply: (task) => task ?? created }
    }
    case 'task.patch': {
      const { id, set } = command.payload
      if ('projectId' in set) return
      const { title, details, priority, due } = set
      return {
        kind: 'task',
        id,
        apply: (task) => {
          if (!task) return task
          const { due: _due, ...rest } = task
          const next: Task = { ...rest, ...(title !== undefined && { title: title.trim() }), ...(details !== undefined && { details }), ...(priority !== undefined && { priority }), updatedAt: now }
          const nextDue = 'due' in set ? (due ?? undefined) : task.due
          return nextDue === undefined ? next : { ...next, due: nextDue }
        },
      }
    }
    case 'task.move': {
      const { id, status } = command.payload
      const task = cache.task(id)
      if (!task || status === task.status || !lanesFor(task).includes(status)) return
      const order = topOf(column(task.projectId, status, id).map((t) => t.order))
      return { kind: 'task', id, apply: (current) => current && withStatus(current, status, order, now) }
    }
    case 'task.place': {
      const { id, status, beforeId, afterId } = command.payload
      const task = cache.task(id)
      if (!task || !lanesFor(task).includes(status)) return
      const col = column(task.projectId, status, id)
      // Right above `beforeId`, else right below `afterId`, else the top (the server's rule).
      let at = 0
      if (beforeId !== undefined) at = col.findIndex((t) => t.id === beforeId)
      else if (afterId !== undefined) at = col.findIndex((t) => t.id === afterId) + 1 || -1
      if (at < 0) return
      const order = orderBetween(col[at - 1]?.order, col[at]?.order)
      if (order === null) return
      return { kind: 'task', id, apply: (current) => current && (status === current.status ? { ...current, order, updatedAt: now } : withStatus(current, status, order, now)) }
    }
    case 'task.delete':
      return { kind: 'task', id: command.payload.id, apply: () => undefined }
    case 'project.patch': {
      const { id, set } = command.payload
      return { kind: 'project', id, apply: (project) => project && { ...project, ...set } }
    }
    default:
      return undefined
  }
}
