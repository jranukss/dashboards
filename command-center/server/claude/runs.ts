/**
 * Background runs started by v1 (R-CL-3b, R-CL-10, R-CL-34, R-CL-40; architecture §5.3; TQ-013 A). Command Center no longer starts
 * `claude -p`: a background start is an app session Juan is not looking at. What is left is a v1 run that is still alive when the
 * server starts: its pid is stored on the task, so it is adopted and followed until it ends (the status keeps coming from the
 * transcript, the follower), Stop ends its process tree and leaves the task in Waiting, and once it ends `resume` gives the
 * conversation an app session record so Juan continues it in chat.
 */
import { SYSTEM_ACCOUNT } from '../../shared/accounts.ts'
import type { ClaudeSession, Store as StoreData, Task } from '../../shared/model.ts'
import { topOf } from '../../shared/order.ts'
import { liveRuns as liveOf } from '../../shared/runs.ts'
import { hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'
import { isAlive, killTree, processStartTime } from '../host/processes.ts'
import type { ProjectHooks } from '../store/commands/index.ts'
import type { Store } from '../store/store.ts'
import { NOT_HERE } from './start.ts'
import type { Refusal } from './start.ts'

export const NO_CLI = "the Claude CLI wasn't found. See Settings → Machine."
export const NOT_RUNNING = 'Claude is not running on this task.'
const STOP_FAILED = "Couldn't stop Claude: "
export const WONT_END = `${STOP_FAILED}the process wouldn't end.`
/** How often a run adopted after a restart is checked for being gone (it is not our child, so no exit event comes). */
export const ADOPTED_POLL_MS = 3000
/** A process is the run recorded on a task when it started no earlier than this before the task's `startedAt` (the process starts first)... */
const STARTED_BEFORE_MS = 60_000
/** ...and no later than this after it. */
const STARTED_AFTER_MS = 5000

/** What only a process of v1 left on the task's session: gone once the conversation is an app session. */
const RUN_ONLY = ['pid', 'runStartedAt', 'failed', 'repliedAt', 'permissionMode'] as const

export type StoppedBy = 'you' | 'archive' | 'delete' | 'helper-restart' | 'helper-stop'
export type StopResult = { ok: true } | Refusal

/** What the task's history says when its run or session was stopped. */
export const STOPPED_TEXT: Record<StoppedBy, string> = {
  you: 'Stopped by you',
  archive: 'Stopped when the project was archived',
  delete: 'Stopped when the project was deleted',
  'helper-restart': 'Stopped because the background helper restarted',
  'helper-stop': 'Stopped when the background helper was stopped',
}

export interface Runs {
  /** Ends the run's process tree and moves the task to Waiting (R-CL-34). */
  stop(taskId: string, options?: { by?: StoppedBy }): Promise<StopResult>
  /** Gives the task's ended v1 conversation an app session record, so it resumes in chat; answers the record's id. A task that has one already answers it. */
  resume(taskId: string): Promise<{ ok: true; sessionId: string } | Refusal>
  /** Picks up the runs the task records say are still alive and are really those runs, and forgets (and logs) the pids of the rest, so they are never counted or stopped. Nothing it forgets is ever killed. */
  adopt(): Promise<void>
  /** Stops watching adopted runs; the processes keep running. */
  close(): void
}

export interface RunsOptions {
  store: Store
  host?: HostEnv
  now?: () => number
  pollMs?: number
  /** When a process started, asked before a recorded pid is adopted or killed; tests replace it. */
  startTime?: (pid: number) => Promise<number | undefined>
  /** Problems worth a line in the server log. Never given a prompt or a transcript. */
  log?: (message: string) => void
}

/** The live background runs of a project: in `tasks`, or in a pending project delete. */
function liveRuns(data: Readonly<StoreData>, projectId: string): Task[] {
  return liveOf([...data.tasks, ...pendingTasks(data)].filter((t) => t.projectId === projectId))
}

const pendingTasks = (data: Readonly<StoreData>): Task[] => data.pendingDeletes.flatMap((d) => (d.kind === 'project' ? (d.tasks ?? []) : []))

/**
 * What archiving or deleting a project does to its runs (2026-11-02 ruling): `stop` is called once for each live background run,
 * after the command's change was kept. A stop that fails is logged and never fails the command; its reason is handed back so the
 * command's answer can carry the warning (a run that was already gone, 409, is not a failure).
 */
export function projectHooks(store: Store, stop: Runs['stop'], log: (message: string) => void = console.warn): ProjectHooks {
  const stopAll = async (projectId: string, by: StoppedBy): Promise<string[]> => {
    const failures = await Promise.all(
      liveRuns(store.get(), projectId).map(async (task) => {
        let reason: string | undefined
        try {
          const result = await stop(task.id, { by })
          if (!result.ok && result.status !== 409) reason = result.error.replace(STOP_FAILED, '').replace(/\.$/, '')
        } catch (e) {
          reason = (e as Error).message
        }
        if (reason !== undefined) log(`Could not stop the run of task ${task.id}: ${reason}`)
        return reason
      }),
    )
    return failures.filter((r): r is string => r !== undefined)
  }
  return { onArchive: (projectId) => stopAll(projectId, 'archive'), onDelete: (projectId) => stopAll(projectId, 'delete') }
}

/** The task wherever it is held: a pending project delete keeps its tasks out of `tasks` until Undo. */
const findTask = (draft: StoreData, taskId: string): Task | undefined => draft.tasks.find((t) => t.id === taskId) ?? pendingTasks(draft).find((t) => t.id === taskId)

export function createRuns({ store, host = hostEnv(), now = Date.now, pollMs = ADOPTED_POLL_MS, startTime = (pid) => processStartTime(pid, host), log = console.warn }: RunsOptions): Runs {
  /** The adopted runs: task id to pid. */
  const live = new Map<string, number>()
  /** Tasks being stopped now: a second Stop (a tab, an archive) must not kill the same pid again. */
  const stopping = new Set<string>()
  let timer: NodeJS.Timeout | undefined

  /** The task no longer has this pid: its process is gone. The status stays with the follower. */
  function forget(taskId: string, pid: number) {
    store.apply((draft) => {
      const session = findTask(draft, taskId)?.session
      if (session?.pid !== pid) return false
      delete session.pid
      delete session.runStartedAt
      return true
    })
  }

  /** Whether the process with this id is the run recorded on the task, not a program that got the number later (ids are reused). */
  async function isRecordedRun(pid: number, startedAt: number): Promise<boolean> {
    const started = await startTime(pid)
    return started !== undefined && started >= startedAt - STARTED_BEFORE_MS && started <= startedAt + STARTED_AFTER_MS
  }

  /** An adopted run is over without Stop: its pid is forgotten and the follower reads how it ended. */
  function ended(taskId: string, pid: number) {
    if (live.get(taskId) !== pid) return
    live.delete(taskId)
    if (!live.size) clearInterval(timer)
    forget(taskId, pid)
  }

  function watchAdopted() {
    timer ??= setInterval(() => {
      for (const [taskId, pid] of live) if (!isAlive(pid)) ended(taskId, pid)
    }, pollMs)
    timer.unref()
  }

  /** Records the stop on the task: Waiting at the top of the lane, the pid gone, `stopped` set. */
  function settle(taskId: string, pid: number, by: StoppedBy): StopResult {
    const at = now()
    store.apply((draft) => {
      const task = findTask(draft, taskId)
      if (!task?.session || task.session.pid !== pid) return false
      const inPending = !draft.tasks.includes(task)
      if (task.status !== 'waiting') {
        if (!inPending) task.order = topOf(draft.tasks.filter((t) => t.projectId === task.projectId && t.status === 'waiting' && t !== task).map((t) => t.order))
        task.status = 'waiting'
      }
      task.history.push({ at, status: 'waiting', text: STOPPED_TEXT[by] })
      delete task.doneAt
      delete task.session.pid
      delete task.session.runStartedAt
      delete task.session.manualMoveAt
      task.session.stopped = { by, at }
      task.updatedAt = at
      return true
    })
    return { ok: true }
  }

  /** The record that holds a v1 conversation, like the migration makes (T15.01): the id is the task's, the state follows its lane. */
  function recordOf(task: Task, session: NonNullable<Task['session']>, cliSessionId: string): ClaudeSession {
    const at = now()
    return {
      id: `s-${task.id}`,
      claudeSessionId: cliSessionId,
      // A conversation v1 started: it ran on Juan's own login.
      accountId: SYSTEM_ACCOUNT,
      owner: { kind: 'task', taskId: task.id },
      cwd: session.folder,
      title: task.title,
      view: 'chat',
      permissionMode: session.permissionMode ?? 'acceptEdits',
      ...(session.model && { model: session.model }),
      state: task.status === 'waiting' ? 'waiting' : 'idle',
      ...(session.question && { question: session.question }),
      ...(session.finalText && { finalText: session.finalText }),
      createdAt: session.startedAt,
      updatedAt: session.lastActivityAt ?? at,
      ...(session.lastActivityAt !== undefined && { lastActivityAt: session.lastActivityAt }),
      rev: 1,
    }
  }

  async function resume(taskId: string): Promise<{ ok: true; sessionId: string } | Refusal> {
    const data = store.get()
    const task = findTask(data, taskId)
    if (!task) return NOT_HERE
    const { session } = task
    if (session?.kind === 'app' && session.appSessionId) return { ok: true, sessionId: session.appSessionId }
    const cliSessionId = session?.cliSessionId
    if (session?.kind !== 'background' || !cliSessionId) return { ok: false, status: 409, error: 'This task has no Claude conversation to resume.' }
    if (live.has(taskId) || session.pid !== undefined) return { ok: false, status: 409, error: 'Claude is still working on this task.' }
    const project = data.projects.find((p) => p.id === task.projectId)
    if (project?.closedAt !== undefined) return { ok: false, status: 409, error: `${project?.name ?? 'The project'} is archived. Unarchive it to continue Claude.` }
    const record = recordOf(task, session, cliSessionId)
    const saved = store.apply((draft) => {
      const current = draft.tasks.find((t) => t.id === taskId)
      if (current?.session?.kind !== 'background' || current.session.cliSessionId !== cliSessionId || current.session.pid !== undefined) return false
      if (!draft.sessions.some((s) => s.id === record.id)) draft.sessions.push(record)
      const linked: NonNullable<Task['session']> = { ...current.session, kind: 'app', appSessionId: record.id }
      for (const key of RUN_ONLY) delete linked[key]
      current.session = linked
      current.updatedAt = record.updatedAt
      return true
    })
    return saved ? { ok: true, sessionId: record.id } : { ok: false, status: 409, error: 'Claude is still working on this task.' }
  }

  return {
    resume,

    async stop(taskId, { by = 'you' } = {}) {
      const task = findTask(store.get(), taskId)
      if (!task) return NOT_HERE
      const { session } = task
      const pid = live.get(taskId) ?? session?.pid
      if (session?.kind !== 'background' || pid === undefined || session.stopped || stopping.has(taskId)) return { ok: false, status: 409, error: NOT_RUNNING }
      stopping.add(taskId)
      try {
        // A run this server only adopted, or a record it never adopted, is checked before it is killed.
        if (!(await isRecordedRun(pid, session.runStartedAt ?? session.startedAt))) {
          live.delete(taskId)
          forget(taskId, pid)
          return { ok: false, status: 409, error: NOT_RUNNING }
        }
        live.delete(taskId)
        const killed = await killTree(pid, host)
        if (!killed && isAlive(pid)) {
          live.set(taskId, pid)
          return { ok: false, status: 500, error: WONT_END }
        }
        return settle(taskId, pid, by)
      } finally {
        stopping.delete(taskId)
      }
    },

    async adopt() {
      const data = store.get()
      const recorded = liveOf([...data.tasks, ...pendingTasks(data)])
      for (const task of recorded) {
        const pid = task.session!.pid!
        if (isAlive(pid) && (await isRecordedRun(pid, task.session!.runStartedAt ?? task.session!.startedAt))) live.set(task.id, pid)
        else {
          log(`The run of task ${task.id} (pid ${pid}) is not running any more; its pid was cleared`)
          forget(task.id, pid)
        }
      }
      if (live.size) watchAdopted()
    },

    close() {
      clearInterval(timer)
      timer = undefined
    },
  }
}
