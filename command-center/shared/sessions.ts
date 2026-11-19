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
export function sessionForTask(store: Pick<Store, 'sessions'>, task: Pick<Task, 'id' | 'session'>): ClaudeSession | undefined {
  const appSessionId = task.session?.appSessionId
  const linked = appSessionId === undefined ? undefined : store.sessions.find((s) => s.id === appSessionId)
  return linked ?? sessionsByOwner(store.sessions, { kind: 'task', taskId: task.id }).at(-1)
}
