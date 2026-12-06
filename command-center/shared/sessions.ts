/** Selectors over `Store.sessions` (v2 architecture §4). Sessions never count as tasks, so lanes and counts ignore them. */
import type { ClaudeSession, Store, Task } from './model.ts'

type Owner = ClaudeSession['owner']

function sameOwner(a: Owner, b: Owner): boolean {
  if (a.kind === 'task') return b.kind === 'task' && a.taskId === b.taskId
  if (a.kind === 'project') return b.kind === 'project' && a.projectId === b.projectId
  return b.kind === 'general'
}

/** The sessions one owner has, oldest first: a task's, a project's, or the general conversations. */
export const sessionsByOwner = (sessions: readonly ClaudeSession[], owner: Owner): ClaudeSession[] =>
  sessions.filter((s) => sameOwner(s.owner, owner)).sort((a, b) => a.createdAt - b.createdAt)

/** The session the task points at, or the newest one it owns when it points at none. */
export function sessionForTask(store: { sessions: readonly ClaudeSession[] }, task: Pick<Task, 'id' | 'session'>): ClaudeSession | undefined {
  const appSessionId = task.session?.appSessionId
  const linked = appSessionId === undefined ? undefined : store.sessions.find((s) => s.id === appSessionId)
  return linked ?? sessionsByOwner(store.sessions, { kind: 'task', taskId: task.id }).at(-1)
}

/** A session Claude is busy with or waiting on Juan for: the ones archiving or deleting an owner stops (product/v2/sessions.md rules 21, 23). */
export const isRunning = (session: Pick<ClaudeSession, 'state'>): boolean => session.state === 'working' || session.state === 'waiting'

/** Whether the session's project, or its task's project, is archived: its sessions are read-only until Unarchive (sessions.md rule 22). General conversations never are. */
export function inArchivedProject(data: Pick<Store, 'projects' | 'tasks'>, session: Pick<ClaudeSession, 'owner'>): boolean {
  const { owner } = session
  const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? data.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
  return data.projects.find((p) => p.id === projectId)?.closedAt !== undefined
}

/** The sessions of one project, its tasks' included, that are working or waiting. The server stops exactly these and the dialogs count exactly these. */
export function runningSessions(sessions: readonly ClaudeSession[], tasks: readonly Pick<Task, 'id' | 'projectId'>[], projectId: string): ClaudeSession[] {
  const taskIds = new Set(tasks.filter((t) => t.projectId === projectId).map((t) => t.id))
  return sessions.filter((s) => isRunning(s) && (s.owner.kind === 'project' ? s.owner.projectId === projectId : s.owner.kind === 'task' && taskIds.has(s.owner.taskId)))
}
