/**
 * What the helper tells the app about Juan's attention (T20.09, ADR-021), over the control pipe's subscription: `attention`, the numbers the tray shows, and
 * `notify`, one push per question and per finished turn (T20.10 uses them too). `waiting` is Home's header count (`waitingForJuan`, archived projects left
 * out), `working` the sessions working or waiting (`GET /api/host`'s `activeSessions`, the C-HLP-2 count), `notify` the Settings switch.
 */
import { waitingForJuan } from '../../shared/counts.ts'
import type { SessionEvent } from '../../shared/live.ts'
import { isRunning } from '../../shared/sessions.ts'
import type { Store as StoreData } from '../../shared/model.ts'
import type { Store } from '../store/store.ts'

export interface Attention {
  waiting: number
  working: number
  notify: boolean
}

export interface Notify {
  kind: 'waiting' | 'finished'
  sessionId: string
  taskId?: string
  title: string
  /** The project's name, absent for a general task or conversation. */
  project?: string
  /** The question line (C-NOTE-2), for a waiting prompt whose session has one. */
  line?: string
  archived: boolean
}

export const attentionOf = (data: Pick<StoreData, 'projects' | 'tasks' | 'sessions' | 'settings'>): Attention => ({
  waiting: waitingForJuan(data).count,
  working: data.sessions.filter(isRunning).length,
  notify: data.settings?.notifications === 'on',
})

const closed = (data: Pick<StoreData, 'projects'>, projectId: string | undefined) => projectId !== undefined && data.projects.find((p) => p.id === projectId)?.closedAt !== undefined

/** The push for a `question` or `finished` event, or undefined when the record it names is gone. It carries what main needs for the OS notification's text (C-NOTE-2, C-NOTE-3). */
export function notifyOf(event: SessionEvent, data: Pick<StoreData, 'projects' | 'tasks' | 'sessions'>): Notify | undefined {
  const kind = event.kind === 'question' ? 'waiting' : 'finished'
  const projectName = (projectId: string | undefined) => (projectId === undefined ? undefined : data.projects.find((p) => p.id === projectId)?.name)
  const named = (project: string | undefined, line: string | undefined) => ({ ...(project && { project }), ...(kind === 'waiting' && line && { line }) })
  if (event.taskId !== undefined) {
    const task = data.tasks.find((t) => t.id === event.taskId)
    if (!task) return undefined
    const sessionId = task.session?.appSessionId ?? task.session?.cliSessionId ?? task.id
    const line = data.sessions.find((s) => s.id === sessionId)?.question
    return { kind, sessionId, taskId: task.id, title: task.title, ...named(projectName(task.projectId), line), archived: closed(data, task.projectId) }
  }
  const session = data.sessions.find((s) => s.id === event.sessionId)
  if (!session) return undefined
  const projectId = event.owner.kind === 'project' ? event.owner.projectId : undefined
  return { kind, sessionId: session.id, title: session.title, ...named(projectName(projectId), session.question), archived: projectId !== undefined && closed(data, projectId) }
}

const same = (a: Attention, b: Attention) => a.waiting === b.waiting && a.working === b.working && a.notify === b.notify

export interface AttentionFeed {
  /** The last numbers sent, or undefined before the first. */
  current(): Attention | undefined
  /** An event the helper published: a `notify` push when it names a record that exists. */
  event(event: SessionEvent): void
  stop(): void
}

/** Recomputes the numbers on every store change and calls `push` when one of them changed (and once at the start). */
export function createAttentionFeed({ store, push }: { store: Store; push: (message: { cmd: 'attention' } & Attention | { cmd: 'notify' } & Notify) => void }): AttentionFeed {
  let last: Attention | undefined
  const refresh = () => {
    const next = attentionOf(store.get())
    if (last && same(last, next)) return
    last = next
    push({ cmd: 'attention', ...next })
  }
  refresh()
  const stop = store.subscribe(refresh)
  return {
    current: () => last,
    event(event) {
      const notify = notifyOf(event, store.get())
      if (notify) push({ cmd: 'notify', ...notify })
    },
    stop,
  }
}
