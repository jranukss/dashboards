import { dueGroup } from '../../../shared/dates.ts'
import type { Task } from '../../../shared/model.ts'

/** What archiving changes for a project's tasks, with real counts (product/screens/dialogs.md, "Archive ‹project›?"). */
export interface ArchiveFacts {
  /** Open tasks (not Done): they stay as they are. */
  open: number
  /** Background runs working now: archiving stops them (Q-008). */
  runs: number
  /** Conversations in the Claude desktop app that keep running there. */
  desktop: number
  /** Tasks due today or within the next 7 days: they leave Due dates (Q-015). */
  due: number
  /** Questions from Claude that stop showing in Waiting for you. */
  questions: number
}

const isLive = (t: Task, kind: 'background' | 'desktop', status: Task['status'][]) => t.session?.kind === kind && !t.session.stopped && status.includes(t.status)

/** Conversations in the Claude desktop app that are running (working or asking), and so keep running when the project is archived. */
export const desktopRunning = (tasks: readonly Task[]): number => tasks.filter((t) => isLive(t, 'desktop', ['progress', 'waiting'])).length

/** Counts for the Archive dialog. `today` is a local date (YYYY-MM-DD). */
export function archiveFacts(tasks: readonly Task[], today: Date): ArchiveFacts {
  const open = tasks.filter((t) => t.status !== 'done')
  return {
    open: open.length,
    runs: open.filter((t) => isLive(t, 'background', ['progress'])).length,
    desktop: desktopRunning(open),
    due: open.filter((t) => t.due && ['today', 'tomorrow', 'next7'].includes(dueGroup(t.due, today))).length,
    questions: open.filter((t) => t.status === 'waiting' && t.session?.question).length,
  }
}

/** Background runs that archiving stopped: the archived banner says how many (CR-014). */
export const stoppedRuns = (tasks: readonly Task[]): number => tasks.filter((t) => t.session?.stopped?.by === 'archive').length

const many = (n: number, one: string, other: string) => (n === 1 ? `1 ${one}` : `${n} ${other}`)

/** The lines of the Archive dialog; only those that apply, never "paused". */
export function archiveLines(f: ArchiveFacts): string[] {
  return [
    f.open > 0 && `${f.open} open ${f.open === 1 ? 'task stays' : 'tasks stay'} as ${f.open === 1 ? 'it is' : 'they are'}`,
    f.runs > 0 && (f.runs === 1 ? '1 background run stops now; its conversation is kept.' : `${f.runs} background runs stop now; their conversations are kept.`),
    f.desktop > 0 && `${many(f.desktop, 'conversation', 'conversations')} in the Claude desktop app ${f.desktop === 1 ? 'keeps' : 'keep'} running there.`,
    f.due > 0 && `${many(f.due, 'task is', 'tasks are')} due in the next 7 days and ${f.due === 1 ? 'leaves' : 'leave'} Due dates.`,
    f.questions > 0 && `${many(f.questions, 'question', 'questions')} from Claude ${f.questions === 1 ? 'stops' : 'stop'} showing in Waiting for you`,
  ].filter((line): line is string => line !== false)
}

/** The session sentences of the archived banner (Q-008), each only when it applies. */
export function bannerSentences(stopped: number, desktop: number): string[] {
  return [
    stopped > 0 && (stopped === 1 ? '1 background run was stopped; its conversation is kept.' : `${stopped} background runs were stopped; their conversations are kept.`),
    desktop > 0 && `${many(desktop, 'conversation', 'conversations')} in the Claude desktop app ${desktop === 1 ? 'keeps' : 'keep'} running there.`,
  ].filter((line): line is string => line !== false)
}
