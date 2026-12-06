/**
 * The session follower (R-CL-12, R-CL-20, R-CL-22, R-CL-26, Q-004, Q-039; ADR-005). Every 3 s, and at
 * once on start and on a nudge, it reads each linked session's transcript, and moves the task to the lane Claude's state means. Status always comes from the files,
 * so polling alone is correct; hooks only make it sooner. Transitions are written to the task through
 * the store; live details go to the LiveMap.
 */
import type { LiveEntry, LiveMessage, LiveState, SessionEvent } from '../../shared/live.ts'
import type { Task, TaskSession } from '../../shared/model.ts'
import type { Store } from '../store/store.ts'
import type { HookFeed } from './hooks/events.ts'
import { createLiveMap } from './live.ts'
import type { LiveMap } from './live.ts'
import { deriveStatus } from './status.ts'
import type { DerivedStatus } from './status.ts'
import { isArchived, writeTransitions } from './taskWrite.ts'
import type { Transition } from './taskWrite.ts'
import { findTranscript, readTranscriptTail } from './transcript.ts'
import type { TranscriptInfo } from './transcript.ts'

export const POLL_MS = 3000
/** A session whose transcript moved this long ago with no hook event from it makes the hooks look silent. */
export const HOOK_SILENCE_MS = 10_000

export interface FollowerOptions {
  store: Store
  /** Claude CLI's home, where `projects/` holds the transcripts. */
  home: string
  publishLive: (message: LiveMessage) => void
  publishEvent: (event: SessionEvent) => void
  /** What the hook endpoint heard (T12.04); without it the follower works from the files alone. */
  hooks?: HookFeed
  /** Whether the chat session manager runs this app session now (T15.06): it writes that task's status itself, so the follower leaves it alone. */
  managed?: (appSessionId: string) => boolean
  now?: () => number
  intervalMs?: number
  /** Problems worth a line in the server log. Never given a task's text or a transcript's. */
  log?: (message: string) => void
}

export interface Follower {
  /** Polls now and then every interval. */
  start(): void
  /** Polls once, after the one in progress if there is one (a hook event nudges it, T12.04). */
  nudge(): Promise<void>
  /** Stops the timer and waits for the poll in progress. */
  stop(): Promise<void>
  live: LiveMap
}

/** A task with a linked session that is not stopped. */
type Followed = Task & { session: TaskSession & { cliSessionId: string } }

const LIVE_STATE: Record<DerivedStatus['status'], LiveState> = { progress: 'working', waiting: 'waiting', review: 'finished' }

/** A stopped run's Waiting state belongs to Stop (R-CL-34) and a failed run's to its failure (T07.07), so neither is followed. */
const isFollowed = (task: Task): task is Followed => !!task.session?.cliSessionId && !task.session.stopped && !task.session.failed

export function createFollower({ store, home, publishLive, publishEvent, hooks, managed, now = Date.now, intervalMs = POLL_MS, log = console.warn }: FollowerOptions): Follower {
  const live = createLiveMap(publishLive)
  let timer: NodeJS.Timeout | undefined
  let inflight: Promise<void> | undefined
  let again = false

  // ---- following (R-CL-20, R-CL-22, Q-004) ----

  /** What the transcript means for the task, or undefined when nothing changes. */
  function transition(task: Followed, info: TranscriptInfo, derived: DerivedStatus): Transition | undefined {
    const { session } = task
    // Juan's move sticks until Claude shows activity after it; a Done task never moves without activity (Q-004, R-CL-26).
    const stickyUntil = session.manualMoveAt ?? (task.status === 'done' ? task.doneAt : undefined)
    if (stickyUntil !== undefined && info.lastActivityAt <= stickyUntil) return undefined
    // A reply is saved before the resumed run writes its first line: the transcript still ends with the question Juan just answered (BUG-078).
    if (session.repliedAt !== undefined && info.lastActivityAt <= session.repliedAt) return undefined
    // A move to clear (`manualMoveAt`) is a change too; so is a new question or a new final message in the same lane.
    const changes = derived.status !== task.status || session.manualMoveAt !== undefined || (derived.status === 'waiting' && derived.question !== session.question) || (derived.status === 'review' && derived.finalText !== session.finalText)
    return changes ? { taskId: task.id, cliSessionId: session.cliSessionId, appSessionId: session.appSessionId, from: task.status, manualMoveAt: session.manualMoveAt, derived, lastActivityAt: info.lastActivityAt } : undefined
  }

  async function observe(task: Followed) {
    try {
      const file = await findTranscript(task.session.cliSessionId, home)
      if (!file) return undefined
      const info = await readTranscriptTail(file)
      return { task, info, derived: deriveStatus({ transcript: info, background: task.session.kind === 'background', hook: hooks?.latest(task.session.cliSessionId) }) }
    } catch (e) {
      log(`Command Center could not read the session of task ${task.id}: ${(e as Error).message}`)
    }
  }

  // ---- hooks (R-CL-27, ADR-009) ----

  /** Keeps `noEventsSince` on the hooks record: set while a followed session ran with no hook event from it, cleared once none does. */
  function noteSilence(seen: { task: Followed; info: TranscriptInfo }[], at: number) {
    const record = store.get().meta.hooks
    if (!hooks || record?.state !== 'installed') return
    // A session that moved before the hooks were installed or the server started could not have sent anything we heard.
    const since = Math.max(record.at, hooks.since)
    const silent = seen.some(({ task, info }) => info.lastActivityAt > since && at - info.lastActivityAt > HOOK_SILENCE_MS && !hooks.latest(task.session.cliSessionId))
    if (silent === (record.noEventsSince !== undefined)) return
    store.apply((draft) => {
      const current = draft.meta.hooks
      if (current?.state !== 'installed') return
      if (silent) current.noEventsSince = current.lastEventAt ?? current.at
      else delete current.noEventsSince
    })
  }

  const isManaged = (task: Task) => task.session?.kind === 'app' && task.session.appSessionId !== undefined && !!managed?.(task.session.appSessionId)

  async function pollOnce() {
    const at = now()
    try {
      const seen = (await Promise.all(store.get().tasks.filter((t): t is Followed => isFollowed(t) && !isManaged(t)).map(observe))).filter((s) => s !== undefined)
      noteSilence(seen, at)
      const transitions = seen.flatMap(({ task, info, derived }) => transition(task, info, derived) ?? [])
      const events = transitions.length ? writeTransitions(store, transitions, at) : []

      const data = store.get()
      const tracked = new Set<string>()
      for (const { task, info, derived } of seen) {
        tracked.add(task.id)
        const entry: LiveEntry = { state: LIVE_STATE[derived.status], startedAt: task.session.startedAt, lastActivityAt: info.lastActivityAt }
        if (derived.activity) entry.activity = derived.activity
        if (isArchived(data, task)) entry.quiet = true
        live.set(task.id, entry)
      }
      for (const id of live.ids()) if (!tracked.has(id)) live.set(id, undefined)
      events.forEach(publishEvent)
    } catch (e) {
      log(`Command Center could not follow its Claude sessions: ${(e as Error).message}`)
    }
  }

  /** One poll at a time: a request that arrives during a poll asks for one more after it. */
  function run(): Promise<void> {
    if (inflight) {
      again = true
      return inflight
    }
    inflight = (async () => {
      do {
        again = false
        await pollOnce()
      } while (again)
    })().finally(() => {
      inflight = undefined
    })
    return inflight
  }

  return {
    live,
    start() {
      if (timer) return
      timer = setInterval(() => void run(), intervalMs)
      timer.unref()
      void run()
    },
    nudge: run,
    async stop() {
      clearInterval(timer)
      timer = undefined
      await inflight
    },
  }
}
