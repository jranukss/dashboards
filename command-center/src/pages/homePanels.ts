/** What the Waiting and Claude-working panels list, picked from the store and the live readings (product AttentionPanel.md, ClaudeWorkingPanel.md). */
import { duration } from '../../shared/dates.ts'
import type { Project, Task } from '../../shared/model.ts'
import type { LiveEntry } from '../../shared/live.ts'
import type { AttentionItem } from '../ds/organisms/AttentionPanel'
import type { ClaudeWorkingItem } from '../ds/organisms/ClaudeWorkingPanel'
import { askedLine, pendingLaunch } from './boardCards.ts'

/** A task shows on Home when it is general or its project is active (Q-039). */
const onHome = (task: Task, active: ReadonlySet<string>) => task.projectId === undefined || active.has(task.projectId)

/** The tasks in Waiting for you that Home counts, the oldest question first. */
export function waitingTasks(tasks: readonly Task[], projects: readonly Project[]): Task[] {
  const active = new Set(projects.map((p) => p.id))
  const since = (task: Task) => task.session?.askedAt ?? task.updatedAt
  return tasks.filter((t) => t.status === 'waiting' && onHome(t, active)).sort((a, b) => since(a) - since(b))
}

export type WaitingRow = Pick<AttentionItem, 'id' | 'title' | 'project' | 'question' | 'asked'>

export function waitingRows(tasks: readonly Task[], projects: readonly Project[], now: number): WaitingRow[] {
  return waitingTasks(tasks, projects).map((task) => {
    const project = projects.find((p) => p.id === task.projectId)
    const { question, askedAt } = task.session ?? {}
    return {
      id: task.id,
      title: task.title,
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

export type WorkingRow = Pick<ClaudeWorkingItem, 'id' | 'title' | 'project' | 'color' | 'running' | 'activity'>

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
