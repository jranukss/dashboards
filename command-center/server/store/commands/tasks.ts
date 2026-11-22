/**
 * Task commands (architecture §4.1). Each runs on the draft `store.apply` hands it: it checks what the
 * client expected before changing anything, and throws `Conflict` (409) or `Refused` (400), which
 * leaves the store as it was. Orders follow shared/order.ts; History and `doneAt` follow every column
 * change (R-TASK-1, Q-005).
 */
import { randomUUID } from 'node:crypto'
import { TITLE_MAX, TITLE_REQUIRED } from '../../../shared/commands.ts'
import type { TaskFields } from '../../../shared/commands.ts'
import { isIsoDate } from '../../../shared/dates.ts'
import type { PendingDelete, Priority, Status, Store, Task } from '../../../shared/model.ts'
import { bottomOf, orderBetween, renumber, topOf } from '../../../shared/order.ts'
import { STATUS_LABEL, isStatus, lanesFor } from '../../../shared/status.ts'
import { Conflict, Refused } from './errors.ts'
import { idOf, isText, setOf } from './input.ts'
import type { Handler, Input } from './input.ts'

const PRIORITIES: readonly unknown[] = ['none', 'low', 'medium', 'high'] satisfies Priority[]
const FIELDS: readonly string[] = ['title', 'details', 'due', 'priority', 'projectId'] satisfies (keyof TaskFields)[]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function title(value: unknown): string {
  const text = isText(value) ? value.trim() : ''
  if (!text || text.length > TITLE_MAX) throw new Refused(TITLE_REQUIRED)
  return text
}

function details(value: unknown): string {
  if (!isText(value)) throw new Refused('Details must be text.')
  return value
}

/** A due date, or undefined for none. */
function due(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (!isIsoDate(value)) throw new Refused("That due date isn't a real date.")
  return value
}

function priority(value: unknown): Priority {
  if (!PRIORITIES.includes(value)) throw new Refused('Pick a priority: None, Low, Medium or High.')
  return value as Priority
}

/** An existing project's id, or undefined for a general task. */
function projectId(draft: Store, value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  const project = draft.projects.find((p) => p.id === value)
  if (!project) throw new Refused('That project no longer exists.')
  if (project.closedAt !== undefined) throw new Refused(`${project.name} was archived. Pick another project.`)
  return project.id
}

/** Archived projects are read-only: a command can't change their tasks (Juan's decision). */
function assertEditable(draft: Store, task: Task) {
  const project = task.projectId === undefined ? undefined : draft.projects.find((p) => p.id === task.projectId)
  if (project?.closedAt !== undefined) throw new Refused(`${project.name} is archived. Unarchive it to change its tasks.`)
}

function newId(draft: Store, value: unknown): string {
  if (value === undefined) return randomUUID()
  if (!isText(value) || !UUID.test(value)) throw new Refused('A new task id must be a UUID.')
  const held = draft.tasks.some((t) => t.id === value) || draft.pendingDeletes.some((d) => d.recordId === value || d.tasks?.some((t) => t.id === value))
  if (held) throw new Refused('That task id is already in use.')
  return value
}

/** The task, or a 409 with no records when it is gone (deleted in another tab). */
function findTask(draft: Store, id: string): Task {
  const task = draft.tasks.find((t) => t.id === id)
  if (!task) throw new Conflict([])
  return task
}

/** A status the task's board has: five lanes for project tasks, three for general ones. */
function laneStatus(task: Task, value: unknown): Status {
  if (!isStatus(value)) throw new Refused("That isn't a status.")
  if (!lanesFor(task).includes(value)) throw new Refused('General tasks are only Pending, In progress or Done.')
  return value
}

/** Every task of one project (or general) and status top to bottom, older Done ones included (R-TASK-5e). */
const column = (draft: Store, project: string | undefined, status: Status, without?: Task) =>
  draft.tasks.filter((t) => t.projectId === project && t.status === status && t !== without).sort((a, b) => a.order - b.order)

const orders = (tasks: Task[]) => tasks.map((t) => t.order)

/** Changes the column and records it: History "Moved to ‹status›", and `doneAt` while in Done. */
function setStatus(task: Task, status: Status, now: number) {
  if (task.status === status) return
  task.status = status
  task.history.push({ at: now, status, text: `Moved to ${STATUS_LABEL[status]}` })
  if (status === 'done') task.doneAt = now
  else delete task.doneAt
}

/** Moving a card out of In progress gives up a desktop launch that found no session yet: nothing links to it later (Q-043). */
function cancelPendingLaunch(task: Task) {
  const { session } = task
  if (session?.kind === 'desktop' && session.launch && !session.cliSessionId && task.status !== 'progress') delete task.session
}

/** A move Juan made sticks until Claude shows new activity (Q-004). */
function markManualMove(task: Task, now: number) {
  if (task.session) task.session.manualMoveAt = now
}

export const createTask: Handler = (draft, payload, _expect, now) => {
  const id = newId(draft, payload.id)
  const project = projectId(draft, payload.projectId)
  const dueDate = due(payload.due)
  const task: Task = {
    id,
    ...(project !== undefined && { projectId: project }),
    title: title(payload.title),
    details: details(payload.details ?? ''),
    status: 'pending',
    priority: priority(payload.priority ?? 'none'),
    ...(dueDate !== undefined && { due: dueDate }),
    order: bottomOf(orders(column(draft, project, 'pending'))),
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, status: 'pending', text: 'Created' }],
    rev: 0,
  }
  draft.tasks.push(task)
}

export const patchTask: Handler = (draft, payload, expect, now) => {
  const task = findTask(draft, idOf(payload))
  assertEditable(draft, task)
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !FIELDS.includes(f))) throw new Refused("That field can't be changed.")
  if (fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  // Only the fields being changed are compared, so a status change from Claude never breaks this edit (R-DATA-3).
  if (fields.some((f) => (expect[f] ?? null) !== (task[f as keyof TaskFields] ?? null))) throw new Conflict([task])

  if (Object.hasOwn(changes, 'title')) task.title = title(changes.title)
  if (Object.hasOwn(changes, 'details')) task.details = details(changes.details)
  if (Object.hasOwn(changes, 'priority')) task.priority = priority(changes.priority)
  if (Object.hasOwn(changes, 'due')) {
    const dueDate = due(changes.due)
    if (dueDate === undefined) delete task.due
    else task.due = dueDate
  }
  if (Object.hasOwn(changes, 'projectId')) {
    const project = projectId(draft, changes.projectId)
    if (project !== task.projectId) {
      // Claude only finds a session from the folder it ran in, so a project task with a session stays put (Q-037).
      if (task.projectId !== undefined && task.session) throw new Refused(`Linked to a Claude session in ${task.session.folder}`)
      if (project === undefined) delete task.projectId
      else task.projectId = project
      if (!lanesFor(task).includes(task.status)) setStatus(task, 'progress', now)
      task.order = topOf(orders(column(draft, project, task.status, task)))
    }
  }
  task.updatedAt = now
}

/** The index in `col` the moved task takes: right above `beforeId`, else right below `afterId`, else the top. */
function slotIndex(draft: Store, col: Task[], payload: Input): number {
  const at: Partial<Record<'beforeId' | 'afterId', number>> = {}
  for (const key of ['beforeId', 'afterId'] as const) {
    const id = payload[key]
    if (id === undefined) continue
    if (!isText(id)) throw new Refused('A neighbour must be a task id.')
    if (id === payload.id) throw new Refused("A task can't be placed next to itself.")
    at[key] = col.findIndex((t) => t.id === id)
    // The neighbour moved, changed project or went: the client's board is stale.
    if (at[key] < 0) throw new Conflict(draft.tasks.filter((t) => t.id === id))
  }
  if (at.beforeId !== undefined) return at.beforeId
  if (at.afterId !== undefined) return at.afterId + 1
  return 0
}

export const placeTask: Handler = (draft, payload, expect, now) => {
  const task = findTask(draft, idOf(payload))
  assertEditable(draft, task)
  if (!isStatus(expect.status) || typeof expect.order !== 'number') throw new Refused("The move didn't say where the task was expected to be.")
  if (expect.status !== task.status || expect.order !== task.order) throw new Conflict([task])
  const status = laneStatus(task, payload.status)
  const col = column(draft, task.projectId, status, task)
  const at = slotIndex(draft, col, payload)
  let order = orderBetween(col[at - 1]?.order, col[at]?.order)
  if (order === null) {
    renumber(orders(col)).forEach((o, i) => (col[i].order = o))
    order = orderBetween(col[at - 1]?.order, col[at]?.order)!
  }
  task.order = order
  setStatus(task, status, now)
  cancelPendingLaunch(task)
  markManualMove(task, now)
  task.updatedAt = now
}

export const moveTask: Handler = (draft, payload, expect, now) => {
  const task = findTask(draft, idOf(payload))
  assertEditable(draft, task)
  if (!isStatus(expect.status)) throw new Refused("The move didn't say where the task was expected to be.")
  if (expect.status !== task.status) throw new Conflict([task])
  const status = laneStatus(task, payload.status)
  if (status === task.status) return
  task.order = topOf(orders(column(draft, task.projectId, status, task)))
  setStatus(task, status, now)
  cancelPendingLaunch(task)
  markManualMove(task, now)
  task.updatedAt = now
}

/** Takes the task out of every list and keeps it in a pending delete until Undo or finalize (Q-047). */
export const deleteTask: Handler = (draft, payload, expect, now) => {
  const task = findTask(draft, idOf(payload))
  assertEditable(draft, task)
  if (typeof expect.rev !== 'number') throw new Refused("The delete didn't say which version it expected.")
  if (expect.rev !== task.rev) throw new Conflict([task])
  const sessions = draft.sessions.filter((s) => s.owner.kind === 'task' && s.owner.taskId === task.id)
  const pending: PendingDelete = { id: randomUUID(), kind: 'task', recordId: task.id, at: now, record: task, ...(sessions.length && { sessions }) }
  draft.tasks = draft.tasks.filter((t) => t !== task)
  draft.sessions = draft.sessions.filter((s) => !sessions.includes(s))
  draft.pendingDeletes.push(pending)
  return { pendingDeleteId: pending.id, task: { event: 'delete', id: task.id } }
}

/** The pending task delete, or a 409 with no records once it was finalized. */
function pendingTaskDelete(draft: Store, payload: Input): PendingDelete & { record: Task } {
  const id = idOf(payload)
  const pending = draft.pendingDeletes.find((d) => d.id === id && d.kind === 'task' && d.record)
  if (!pending) throw new Conflict([])
  return pending as PendingDelete & { record: Task }
}

/** Puts the task back as it was, in the same column and order, one rev past the deleted one. Works into a project archived meanwhile (BUG-019); refused when its project was deleted. */
export const undoDeleteTask: Handler = (draft, payload) => {
  const pending = pendingTaskDelete(draft, payload)
  const { record } = pending
  if (record.projectId !== undefined && !draft.projects.some((p) => p.id === record.projectId)) throw new Refused('That project no longer exists.')
  draft.pendingDeletes = draft.pendingDeletes.filter((d) => d !== pending)
  draft.tasks.push({ ...record, rev: record.rev + 1 })
  draft.sessions.push(...(pending.sessions ?? []).map((s) => ({ ...s, rev: s.rev + 1 })))
}
