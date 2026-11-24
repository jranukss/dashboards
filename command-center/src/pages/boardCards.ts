import { dueGroup, duration, relative } from '../../shared/dates.ts'
import type { LiveEntry } from '../../shared/live.ts'
import type { Status, Task } from '../../shared/model.ts'
import { hasSession } from '../../shared/runs.ts'
import type { TaskCardProps } from '../ds/molecules/TaskCard'

/** The due line of a card (R-TASK-6): "Oct 24", "Today", "Tomorrow"; overdue is the date, in red, with "N d late". */
export function cardDue(due: string, today: Date): Pick<TaskCardProps, 'due' | 'dueState' | 'dueLate'> {
  const group = dueGroup(due, today)
  if (group === 'today') return { due: 'Today', dueState: 'today' }
  if (group === 'tomorrow') return { due: 'Tomorrow' }
  const [y, m, d] = due.split('-').map(Number)
  const date = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return group === 'overdue' ? { due: date, dueState: 'late', dueLate: relative(due, today) } : { due: date }
}

/**
 * A store task as the Board takes it. It sets no `status`, `onOpen`, `onAction` or `moveMenu`: the Board owns
 * those, and the lane a task sits in is the store's status (architecture §6).
 */
export function cardProps(task: Task, today: Date): TaskCardProps {
  return { id: task.id, title: task.title, priority: task.priority, ...(task.due && cardDue(task.due, today)) }
}

/** The line under the status bar: waiting first when above 0, then in progress and in review, else that nothing waits. */
export function boardSummary(counts: Record<Status, number>): string {
  const parts = []
  if (counts.waiting) parts.push(`${counts.waiting} waiting on you`)
  if (counts.progress) parts.push(`${counts.progress} in progress`)
  if (counts.review) parts.push(`${counts.review} in review`)
  if (!counts.waiting) parts.push('nothing waiting on you')
  return parts.join(' · ')
}

/** What a card shows about Claude right now; `state` is also what decides when its dot pulses (useLiveChange). */
export interface CardLive extends Pick<TaskCardProps, 'live' | 'liveTone' | 'question'> {
  state: 'none' | 'working' | 'waiting'
}

const none: CardLive = { state: 'none' }

/** How long a desktop launch waits for Juan to press send before the card offers Try again (Q-024). The launch itself never times out. */
export const LAUNCH_WAIT_MS = 120_000

/** The task's launch that has not found its session yet: the link was opened and the app has not started it. */
export const pendingLaunch = (task: Task): { at: number } | undefined => (task.session?.kind === 'desktop' && !task.session.cliSessionId ? task.session.launch : undefined)

/** The moment a pending launch's card changes from "confirm and press send" to Try again; undefined for any other task. */
export const launchTryAgainAt = (task: Task): number | undefined => {
  const launch = pendingLaunch(task)
  return launch && launch.at + LAUNCH_WAIT_MS
}

/**
 * The one next action of a card and its Claude tag (product/components/molecules/TaskCard.md): Start in Claude on a project task
 * with no conversation that is not Done; Try again once a launch has waited 2 minutes, nothing before; Open conversation once
 * a conversation exists, and Respond instead once a task with a session waits for Juan (R-CL-30).
 */
export function cardAction(task: Task, now: number): Pick<TaskCardProps, 'claude' | 'action'> {
  const launch = pendingLaunch(task)
  if (launch) return now >= launch.at + LAUNCH_WAIT_MS ? { action: 'retry' } : {}
  if (task.session && task.status === 'waiting') return { claude: true, action: 'respond' }
  if (hasSession(task) || task.chat) return { claude: true, action: 'open' }
  return task.projectId !== undefined && task.status !== 'done' ? { action: 'start' } : {}
}

/** C-HLP-11 and C-HLP-10: the card's reason when the background helper restarted (T20.02) or was stopped (T20.03) under a working or waiting session. */
export const HELPER_REASONS = {
  'helper-restart': 'Stopped because the background helper restarted. Respond to continue.',
  'helper-stop': 'Stopped when the background helper was stopped. Respond to continue.',
} as const

/** What a run that archiving or deleting stopped says on its card: plain on the read-only board, with the way on once it is live again (Q-038, CR-014). A helper restart or stop says C-HLP-11 or C-HLP-10 either way. */
const stoppedLine = (task: Task, archived: boolean): string | undefined => {
  const by = task.session?.stopped?.by
  if (task.status === 'waiting' && (by === 'helper-restart' || by === 'helper-stop')) return HELPER_REASONS[by]
  if (task.status !== 'waiting' || (by !== 'archive' && by !== 'delete')) return undefined
  return `Stopped when the project was ${by === 'archive' ? 'archived' : 'deleted'}${archived ? '' : '. Respond to continue.'}`
}

/** "Asked just now", "Asked 4 min ago", "Asked 2 h ago", or "Asked Oct 16" once it is a day old. */
export function askedLine(ms: number, now: number): string {
  const ago = duration(ms, now)
  return ago === 'now' ? 'Asked just now' : /\d (min|h)$/.test(ago) ? `Asked ${ago} ago` : `Asked ${ago}`
}

/**
 * The live line and question of a card (R-CL-22, product/components/molecules/TaskCard.md). The lane the store puts the task
 * in decides whether the entry applies: a card Juan moved by hand while Claude works shows no dot. Archived
 * projects raise nothing live (`quiet`, Q-039).
 */
export function cardLive(task: Task, entry: LiveEntry | undefined, now: number, archived = false): CardLive {
  const stopped = stoppedLine(task, archived)
  if (stopped) return { state: 'none', live: stopped, liveTone: 'idle' }
  const launch = pendingLaunch(task)
  if (launch) {
    return { state: 'none', liveTone: 'idle', live: now >= launch.at + LAUNCH_WAIT_MS ? 'Not started yet? Press send in Claude desktop, or try again.' : 'Opened in Claude desktop · confirm the folder and press send' }
  }
  const question = task.status === 'waiting' ? task.session?.question : undefined
  // C-START-24: a session the app just made, before Claude has shown any activity.
  const session = task.session
  if (!entry && session?.kind === 'app' && session.lastActivityAt === undefined && !session.stopped && !session.failed && (task.status === 'progress' || task.status === 'pending')) {
    return { state: 'none', live: 'Starting Claude…', liveTone: 'progress' }
  }
  if (!entry || entry.quiet) return question ? { state: 'none', question } : none
  if (entry.replying) return { state: 'working', live: 'Claude is replying…', liveTone: 'progress' }
  if (entry.state === 'working' && task.status === 'progress') {
    return { state: 'working', live: `${entry.activity ?? 'Claude is working'} · ${duration(now - entry.startedAt, now)}`, liveTone: 'progress' }
  }
  if (entry.state === 'waiting' && task.status === 'waiting') {
    return { state: 'waiting', live: askedLine(now - (task.session?.askedAt ?? entry.lastActivityAt), now), liveTone: 'waiting', ...(question && { question }) }
  }
  return question ? { state: 'none', question } : none
}
