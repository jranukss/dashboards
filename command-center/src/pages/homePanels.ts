/** What the Waiting and Claude-working panels list, picked from the store and the live readings (product AttentionPanel.md, ClaudeWorkingPanel.md). */
import { duration } from '../../shared/dates.ts'
import type { WaitingItem } from '../../shared/counts.ts'
import type { ClaudeSession, Project, Task } from '../../shared/model.ts'
import type { LiveEntry } from '../../shared/live.ts'
import type { AttentionItem } from '../ds/organisms/AttentionPanel'
import type { ClaudeWorkingItem } from '../ds/organisms/ClaudeWorkingPanel'
import { askedLine, HELPER_REASONS, pendingLaunch } from './boardCards.ts'

/** A task shows on Home when it is general or its project is active (Q-039). */
const onHome = (task: Task, active: ReadonlySet<string>) => task.projectId === undefined || active.has(task.projectId)

/** The tasks in Waiting for you that Home counts, the oldest question first. */
export function waitingTasks(tasks: readonly Task[], projects: readonly Project[]): Task[] {
  const active = new Set(projects.map((p) => p.id))
  const since = (task: Task) => task.session?.askedAt ?? task.updatedAt
  return tasks.filter((t) => t.status === 'waiting' && onHome(t, active)).sort((a, b) => since(a) - since(b))
}

export type WaitingRow = Pick<AttentionItem, 'id' | 'title' | 'kind' | 'project' | 'question' | 'asked'>

/** The line under a Stopped row: why the helper stopped it, or the error it ended with. */
function stoppedLine(session: { stopped?: { by: string }; error?: string } | undefined): string | undefined {
  const by = session?.stopped?.by
  return by === 'helper-restart' || by === 'helper-stop' ? HELPER_REASONS[by] : session?.error
}

/** C-HOME-4: a session without a task is named by its project, or as a general conversation. */
const ownerLine = (session: ClaudeSession, projects: readonly Project[]): WaitingRow['project'] => {
  if (session.owner.kind !== 'project') return { name: 'General conversation' }
  const { projectId } = session.owner
  const project = projects.find((p) => p.id === projectId)
  return project && { name: `${project.name} · Claude session`, color: project.color }
}

/** The rows of Waiting for you, one per item of `waitingForJuan` and in its order (C-HOME-1 to C-HOME-4). */
export function waitingRows(items: readonly WaitingItem[], projects: readonly Project[], now: number): WaitingRow[] {
  return items.map((item): WaitingRow => {
    if (item.kind === 'session') {
      const { session, reason } = item
      const question = reason === 'stopped' ? stoppedLine(session) : session.question
      return {
        id: session.id,
        title: session.title,
        kind: reason,
        project: ownerLine(session, projects),
        ...(question && { question }),
        ...(reason !== 'stopped' && { asked: askedLine(now - item.since, now) }),
      }
    }
    const { task } = item
    const project = projects.find((p) => p.id === task.projectId)
    const question = item.reason === 'stopped' ? stoppedLine(task.session) : task.session?.question
    const { askedAt } = task.session ?? {}
    return {
      id: task.id,
      title: task.title,
      ...(item.reason && { kind: item.reason }),
      ...(project && { project: { name: project.name, color: project.color } }),
      ...(question && { question }),
      ...(askedAt !== undefined && { asked: askedLine(now - askedAt, now) }),
    }
  })
}

/**
 * The tasks Claude is working on: In progress with a followed session that is working, newest start first. A general task
 * counts only while Claude writes a reply to it (Q-022). A desktop launch that was not sent yet is not running (R-CL-4).
 */
export function workingTasks(tasks: readonly Task[], projects: readonly Project[], live: ReadonlyMap<string, LiveEntry>): { task: Task; entry: LiveEntry }[] {
  const active = new Set(projects.map((p) => p.id))
  const rows: { task: Task; entry: LiveEntry }[] = []
  for (const task of tasks) {
    const entry = live.get(task.id)
    if (!entry || entry.quiet || task.status !== 'progress' || !onHome(task, active) || pendingLaunch(task)) continue
    if (task.projectId === undefined ? entry.replying : entry.state === 'working' && task.session) rows.push({ task, entry })
  }
  return rows.sort((a, b) => b.entry.startedAt - a.entry.startedAt)
}

export type WorkingRow = Pick<ClaudeWorkingItem, 'id' | 'title' | 'project' | 'color' | 'running' | 'activity' | 'href'>

export function workingRows(tasks: readonly Task[], projects: readonly Project[], live: ReadonlyMap<string, LiveEntry>, now: number): WorkingRow[] {
  return workingTasks(tasks, projects, live).map(({ task, entry }) => {
    const project = projects.find((p) => p.id === task.projectId)
    return {
      id: task.id,
      title: task.title,
      ...(project && { project: project.name, color: project.color }),
      ...(entry.replying ? { activity: 'replying' } : { running: duration(now - entry.startedAt, now) }),
    }
  })
}

/** The sessions without a task that are working, in an active project or a general conversation (Q-039), most recently changed first. */
export function workingSessions(sessions: readonly ClaudeSession[], projects: readonly Project[]): ClaudeSession[] {
  const active = new Set(projects.map((p) => p.id))
  return sessions
    .filter((s) => s.state === 'working' && (s.owner.kind === 'general' || (s.owner.kind === 'project' && active.has(s.owner.projectId))))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** A working session's row: its project (or "General conversation"), and the session page as its link. */
export function workingSessionRows(sessions: readonly ClaudeSession[], projects: readonly Project[]): WorkingRow[] {
  return workingSessions(sessions, projects).map((session) => {
    const { owner } = session
    const project = owner.kind === 'project' ? projects.find((p) => p.id === owner.projectId) : undefined
    return {
      id: session.id,
      title: session.title,
      project: project?.name ?? 'General conversation',
      ...(project && { color: project.color }),
      activity: 'working',
      href: `/sessions/${encodeURIComponent(session.id)}`,
    }
  })
}
