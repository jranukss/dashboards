/**
 * Background runs (R-CL-3b, R-CL-10, R-CL-34, R-CL-40; architecture §5.3): `claude -p` in the project's folder with the
 * prompt on stdin, linked to its task by the session id it was given. The pid is stored on the task, so a restarted server
 * adopts a run that is still alive. Stop ends the whole process tree and leaves the task in Waiting; the status of a
 * running task keeps coming from the transcript (the follower), never from here.
 */
import { randomUUID } from 'node:crypto'
import type { ChildProcess } from 'node:child_process'
import type { Store as StoreData, Task } from '../../shared/model.ts'
import { topOf } from '../../shared/order.ts'
import { liveRuns as liveOf } from '../../shared/runs.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { resolveFolder } from '../host/folders.ts'
import { claudeBin } from '../host/locate.ts'
import { hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'
import { isAlive, killTree, processStartTime, spawnChild } from '../host/processes.ts'
import type { ProjectHooks } from '../store/commands/index.ts'
import type { Store } from '../store/store.ts'
import { MISSING_REASON, NOT_HERE, refused, startable } from './start.ts'
import type { Refusal } from './start.ts'
import { NEEDS_INPUT } from './status.ts'

/** What the CLI is told to do when it needs Juan: end the turn with the marker, which makes the task Waiting (R-CL-23). */
export const RUN_SYSTEM_PROMPT = `You are running unattended from a task dashboard; nobody sees your output until your turn ends. If you need a decision or information from the user before you can continue, ask it in your final message and end that message with a line containing exactly ${NEEDS_INPUT}. Do not use that marker otherwise.`
export const NO_CLI = "the Claude CLI wasn't found. See Settings → Machine."
export const NOT_RUNNING = 'Claude is not running on this task.'
const STOP_FAILED = "Couldn't stop Claude: "
export const WONT_END = `${STOP_FAILED}the process wouldn't end.`
/** How often a run adopted after a restart is checked for being gone (it is not our child, so no exit event comes). */
export const ADOPTED_POLL_MS = 3000
/** How long Stop waits for the killed process to be reported gone before it records the stop anyway. */
const EXIT_WAIT_MS = 3000
/** A process is the run recorded on a task when it started no earlier than this before the task's `startedAt` (the process starts first)... */
const STARTED_BEFORE_MS = 60_000
/** ...and no later than this after it. */
const STARTED_AFTER_MS = 5000

export type StoppedBy = 'you' | 'archive' | 'delete'
export type StopResult = { ok: true } | Refusal

const STOPPED_TEXT: Record<StoppedBy, string> = {
  you: 'Stopped by you',
  archive: 'Stopped when the project was archived',
  delete: 'Stopped when the project was deleted',
}

export interface Runs {
  /** Starts `claude -p` for a task with no conversation and links the task to its session id. */
  start(taskId: string, prompt?: unknown): Promise<{ ok: true } | Refusal>
  /** Ends the run's process tree and moves the task to Waiting (R-CL-34). */
  stop(taskId: string, options?: { by?: StoppedBy }): Promise<StopResult>
  /** Picks up the runs the task records say are still alive and are really those runs, and forgets (and logs) the pids of the rest, so they are never counted or stopped. Nothing it forgets is ever killed. */
  adopt(): Promise<void>
  /** Stops watching adopted runs; the processes keep running. */
  close(): void
}

export interface RunsOptions {
  store: Store
  host?: HostEnv
  /** The environment `claude` gets (the host's `process.env` by default). */
  env?: NodeJS.ProcessEnv
  now?: () => number
  pollMs?: number
  /** When a process started, asked before a recorded pid is adopted or killed; tests replace it. */
  startTime?: (pid: number) => Promise<number | undefined>
  /** Problems worth a line in the server log. Never given a prompt or a transcript. */
  log?: (message: string) => void
}

/** A run being tracked: our own child, or only the pid of one a previous server started. */
interface Live {
  pid: number
  child?: ChildProcess
  exited: Promise<void>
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

export function createRuns({ store, host = hostEnv(), env = process.env, now = Date.now, pollMs = ADOPTED_POLL_MS, startTime = (pid) => processStartTime(pid, host), log = console.warn }: RunsOptions): Runs {
  const live = new Map<string, Live>()
  /** Tasks being started now: a second press while the process is starting must not start a second one. */
  const starting = new Set<string>()
  /** Tasks being stopped now: a second Stop (a tab, an archive) must not kill the same pid again. */
  const stopping = new Set<string>()
  let timer: NodeJS.Timeout | undefined

  /** The task wherever it is held: a pending project delete keeps its tasks out of `tasks` until Undo. */
  const findTask = (draft: StoreData, taskId: string): Task | undefined =>
    draft.tasks.find((t) => t.id === taskId) ?? draft.pendingDeletes.flatMap((d) => (d.kind === 'project' ? (d.tasks ?? []) : [])).find((t) => t.id === taskId)

  /** The task no longer has this pid: its process is gone. The status stays with the follower. */
  function forget(taskId: string, pid: number) {
    store.apply((draft) => {
      const session = findTask(draft, taskId)?.session
      if (session?.pid !== pid) return false
      delete session.pid
      return true
    })
  }

  /** Whether the process with this id is the run recorded on the task, not a program that got the number later (ids are reused). */
  async function isRecordedRun(pid: number, startedAt: number): Promise<boolean> {
    const started = await startTime(pid)
    return started !== undefined && started >= startedAt - STARTED_BEFORE_MS && started <= startedAt + STARTED_AFTER_MS
  }

  /** A run we track is over without Stop. */
  function ended(taskId: string, pid: number) {
    if (live.get(taskId)?.pid !== pid) return
    live.delete(taskId)
    forget(taskId, pid)
    if (!live.size) clearInterval(timer)
  }

  function watchAdopted() {
    timer ??= setInterval(() => {
      for (const [taskId, run] of live) if (!run.child && !isAlive(run.pid)) ended(taskId, run.pid)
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
      delete task.session.manualMoveAt
      task.session.stopped = { by, at }
      task.updatedAt = at
      return true
    })
    return { ok: true }
  }

  async function begin(taskId: string, prompt: unknown): Promise<{ ok: true } | Refusal> {
    const ready = startable(store, taskId, prompt)
    if (!ready.ok) return ready
    const { project } = ready
    const folder = await resolveFolder(project.folder)
    if (!folder.ok) return refused(MISSING_REASON[folder.reason](project.name))
    const bin = claudeBin(host)
    if (!bin.found) return refused(NO_CLI)

    const sessionId = randomUUID()
    const permissionMode = project.allowCommands ? 'auto' : 'acceptEdits'
    const args = ['-p', '--output-format', 'json', '--session-id', sessionId, '--permission-mode', permissionMode, '--append-system-prompt', RUN_SYSTEM_PROMPT]
    const child = spawnChild(bin.path, args, { cwd: folder.path, stdin: ready.prompt, env })
    const spawned = await new Promise<{ ok: true; pid: number } | { ok: false; code: string }>((resolve) => {
      child.once('spawn', () => resolve({ ok: true, pid: child.pid! }))
      child.once('error', (e: NodeJS.ErrnoException) => resolve({ ok: false, code: e.code ?? e.message }))
    })
    if (!spawned.ok) return refused(`Claude didn't start (${spawned.code})`)
    const { pid } = spawned
    child.stdout?.resume()
    child.stderr?.resume()
    const exited = new Promise<void>((resolve) =>
      child.once('close', (code) => {
        if (live.get(taskId)?.pid === pid && code) log(`The run of task ${taskId} ended with exit code ${code}`)
        ended(taskId, pid)
        resolve()
      }),
    )
    live.set(taskId, { pid, child, exited })

    const at = now()
    const saved = store.apply((draft) => {
      const current = draft.tasks.find((t) => t.id === taskId)
      if (!current || current.session || current.chat) return false
      current.order = topOf(draft.tasks.filter((t) => t.projectId === current.projectId && t.status === 'progress' && t !== current).map((t) => t.order))
      if (current.status !== 'progress') {
        current.status = 'progress'
        current.history.push({ at, status: 'progress', text: `Moved to ${STATUS_LABEL.progress}` })
      }
      delete current.doneAt
      current.session = { kind: 'background', folder: folder.path, prompt: ready.prompt, startedAt: at, cliSessionId: sessionId, permissionMode, pid }
      current.updatedAt = at
      return true
    })
    if (!saved) {
      live.delete(taskId)
      await killTree(pid, host)
      return NOT_HERE
    }
    return { ok: true }
  }

  return {
    async start(taskId, prompt) {
      if (starting.has(taskId)) return { ok: false, status: 409, error: 'Claude is already being started for this task.' }
      starting.add(taskId)
      try {
        return await begin(taskId, prompt)
      } finally {
        starting.delete(taskId)
      }
    },

    async stop(taskId, { by = 'you' } = {}) {
      const task = findTask(store.get(), taskId)
      if (!task) return NOT_HERE
      const { session } = task
      const run = live.get(taskId)
      const pid = run?.pid ?? session?.pid
      if (session?.kind !== 'background' || pid === undefined || session.stopped || stopping.has(taskId)) return { ok: false, status: 409, error: NOT_RUNNING }
      stopping.add(taskId)
      try {
        // A run this server started is certainly ours; one it only adopted, or a record it never adopted, is checked first.
        if (!run?.child && !(await isRecordedRun(pid, session.startedAt))) {
          live.delete(taskId)
          forget(taskId, pid)
          return { ok: false, status: 409, error: NOT_RUNNING }
        }
        live.delete(taskId)
        const killed = await killTree(pid, host)
        if (!killed && isAlive(pid)) {
          if (run) live.set(taskId, run)
          return { ok: false, status: 500, error: WONT_END }
        }
        await Promise.race([run?.exited, new Promise((resolve) => setTimeout(resolve, EXIT_WAIT_MS).unref())])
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
        if (isAlive(pid) && (await isRecordedRun(pid, task.session!.startedAt))) live.set(task.id, { pid, exited: new Promise(() => undefined) })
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
