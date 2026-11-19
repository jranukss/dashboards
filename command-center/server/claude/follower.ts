/**
 * The session follower (R-CL-12, R-CL-20, R-CL-22, R-CL-26, Q-004, Q-039; ADR-005). Every 3 s, and at
 * once on start and on a nudge, it links pending desktop launches, reads each linked session's
 * transcript, and moves the task to the lane Claude's state means. Status always comes from the files,
 * so polling alone is correct; hooks only make it sooner. Transitions are written to the task through
 * the store; live details go to the LiveMap.
 */
import type { LiveEntry, LiveMessage, LiveState, SessionEvent } from '../../shared/live.ts'
import type { Status, Store as StoreData, Task, TaskSession } from '../../shared/model.ts'
import { topOf } from '../../shared/order.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { sameFolder } from '../host/folders.ts'
import type { Store } from '../store/store.ts'
import { listDesktopRecords, listDesktopTranscripts } from './desktop.ts'
import type { DesktopRecord } from './desktop.ts'
import { LAUNCH_SKEW_MS, linkPendingLaunches } from './linker.ts'
import type { DesktopTranscript, Link } from './linker.ts'
import type { HookFeed } from './hooks/events.ts'
import { createLiveMap } from './live.ts'
import type { LiveMap } from './live.ts'
import { deriveStatus } from './status.ts'
import type { DerivedStatus } from './status.ts'
import { findTranscript, firstUserMessage, readTranscriptTail } from './transcript.ts'
import type { TranscriptInfo } from './transcript.ts'

export const POLL_MS = 3000
/** With several launches in one folder, a new session whose first message is not saved yet waits this long before it goes to the oldest launch. */
export const FIRST_MESSAGE_WAIT_MS = 10_000
/** After a hook event for a session whose desktop record is not read yet, the follower looks again this many times, this far apart, before polling takes over (ADR-009). */
export const HOOK_RETRIES = 4
export const HOOK_RETRY_MS = 250
/** A session whose transcript moved this long ago with no hook event from it makes the hooks look silent. */
export const HOOK_SILENCE_MS = 10_000

export interface FollowerOptions {
  store: Store
  /** Claude CLI's home, where `projects/` holds the transcripts. */
  home: string
  /** The desktop app's data folder, asked on every poll; undefined when it is not installed. */
  desktopDir: () => string | undefined
  publishLive: (message: LiveMessage) => void
  publishEvent: (event: SessionEvent) => void
  /** What the hook endpoint heard (T12.04); without it the follower works from the files alone. */
  hooks?: HookFeed
  /** Waits between the record reads after a hook event; tests replace it. */
  wait?: (ms: number) => Promise<void>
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
  /**
   * A hook event arrived for this session (T12.04): polls at once and, while the session looks like a
   * pending launch whose desktop record is not there yet, up to 4 more times 250 ms apart.
   */
  hookEvent(sessionId: string): Promise<void>
  /** Stops the timer and waits for the poll in progress. */
  stop(): Promise<void>
  live: LiveMap
}

/** A task with a linked session that is not stopped. */
type Followed = Task & { session: TaskSession & { cliSessionId: string } }

/** A change the poll found for one task; it is written only if the task is still as the poll saw it. */
interface Transition {
  taskId: string
  cliSessionId: string
  from: Status
  manualMoveAt?: number
  derived: DerivedStatus
  lastActivityAt: number
}

const LIVE_STATE: Record<DerivedStatus['status'], LiveState> = { progress: 'working', waiting: 'waiting', review: 'finished' }

/** A stopped run's Waiting state belongs to Stop (R-CL-34) and a failed run's to its failure (T07.07), so neither is followed. */
const isFollowed = (task: Task): task is Followed => !!task.session?.cliSessionId && !task.session.stopped && !task.session.failed

const isArchived = (data: Readonly<StoreData>, task: Task) => task.projectId !== undefined && data.projects.find((p) => p.id === task.projectId)?.closedAt !== undefined

export function createFollower({ store, home, desktopDir, publishLive, publishEvent, hooks, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = Date.now, intervalMs = POLL_MS, log = console.warn }: FollowerOptions): Follower {
  const live = createLiveMap(publishLive)
  /** A session's first message never changes, so it is read once. */
  const firstMessages = new Map<string, string>()
  let timer: NodeJS.Timeout | undefined
  let inflight: Promise<void> | undefined
  let again = false
  /** The CLI session ids the desktop records named on the last poll that looked for them. */
  let recordIds = new Set<string>()
  const waiting = new Set<string>()

  // ---- linking (R-CL-11, R-CL-12) ----

  async function readFirstMessages(ids: string[]) {
    await Promise.all(
      ids
        .filter((id) => !firstMessages.has(id))
        .map(async (id) => {
          const file = await findTranscript(id, home)
          const text = file && (await firstUserMessage(file))
          if (text) firstMessages.set(id, text)
        }),
    )
  }

  /** The links for pending launches. Where launches share a folder, a session is matched by its first message (CR07.02-03). */
  async function pendingLinks(pending: Task[], records: DesktopRecord[], transcripts: DesktopTranscript[], at: number): Promise<Link[]> {
    const folders = pending.map((t) => t.session!.folder).filter((f) => pending.filter((t) => sameFolder(t.session!.folder, f)).length > 1)
    const crowded = (cwd: string | undefined) => !!cwd && folders.some((f) => sameFolder(f, cwd))
    let usable = { records, transcripts }
    if (folders.length) {
      await readFirstMessages([...records.filter((r) => crowded(r.cwd)).flatMap((r) => r.cliSessionId ?? []), ...transcripts.filter((t) => crowded(t.cwd)).map((t) => t.id)])
      // A session whose first message is not saved yet could still belong to another launch: give it a moment.
      const settled = (id: string | undefined, cwd: string | undefined, born: number | undefined) => !crowded(cwd) || (!!id && firstMessages.has(id)) || at - (born ?? 0) > FIRST_MESSAGE_WAIT_MS
      usable = { records: records.filter((r) => settled(r.cliSessionId, r.cwd, r.createdAt)), transcripts: transcripts.filter((t) => settled(t.id, t.cwd, t.bornAt)) }
    }
    return linkPendingLaunches(store.get().tasks, usable.records, usable.transcripts, hooks?.starts() ?? [], firstMessages)
  }

  /** Links pending launches, and fills in the desktop id of a task linked before the app's record existed (CR07.02-02). */
  async function link(at: number) {
    const tasks = store.get().tasks
    const pending = tasks.filter((t) => t.session?.kind === 'desktop' && t.session.launch && !t.session.cliSessionId)
    const unfilled = tasks.filter((t) => t.session?.kind === 'desktop' && t.session.cliSessionId && !t.session.desktopSessionId)
    if (!pending.length && !unfilled.length) return
    const dir = desktopDir()
    const records = dir ? await listDesktopRecords(dir) : []
    recordIds = new Set(records.flatMap((r) => r.cliSessionId ?? []))
    const transcripts = pending.length ? await listDesktopTranscripts(Math.min(...pending.map((t) => t.session!.launch!.at)) - LAUNCH_SKEW_MS, home) : []

    const links = pending.length ? await pendingLinks(pending, records, transcripts, at) : []
    const fills = unfilled.flatMap((t) => {
      const record = records.find((r) => r.cliSessionId === t.session!.cliSessionId)
      return record ? [{ taskId: t.id, cliSessionId: t.session!.cliSessionId!, desktopSessionId: record.sessionId }] : []
    })
    if (!links.length && !fills.length) return
    store.apply((draft) => {
      for (const l of [...links, ...fills]) {
        const task = draft.tasks.find((t) => t.id === l.taskId)
        const session = task?.session
        if (!task || !session) continue
        const stillPending = !!session.launch && !session.cliSessionId
        // A link needs the launch to be pending still (moving the card out of In progress cancels it, Q-043); a fill needs the same session.
        if (!stillPending && session.cliSessionId !== l.cliSessionId) continue
        session.cliSessionId = l.cliSessionId
        if (l.desktopSessionId) session.desktopSessionId = l.desktopSessionId
        delete session.launch
        task.updatedAt = at
      }
    })
  }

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
    return changes ? { taskId: task.id, cliSessionId: session.cliSessionId, from: task.status, manualMoveAt: session.manualMoveAt, derived, lastActivityAt: info.lastActivityAt } : undefined
  }

  /** Writes the transitions that still apply in one change, and returns the events they raise. */
  function write(transitions: Transition[], at: number): SessionEvent[] {
    const events: SessionEvent[] = []
    store.apply((draft) => {
      for (const tr of transitions) {
        const task = draft.tasks.find((t) => t.id === tr.taskId)
        const session = task?.session
        // Juan moved it, stopped it or deleted it since the poll read the file: the next poll decides again.
        if (!task || !session || session.cliSessionId !== tr.cliSessionId || session.stopped || session.failed || task.status !== tr.from || session.manualMoveAt !== tr.manualMoveAt) continue
        const { derived } = tr
        const moved = derived.status !== task.status
        const asked = derived.status === 'waiting' && (moved || derived.question !== session.question)
        const finished = derived.status === 'review' && (moved || derived.finalText !== session.finalText)
        if (moved) {
          task.order = topOf(draft.tasks.filter((t) => t.projectId === task.projectId && t.status === derived.status && t !== task).map((t) => t.order))
          task.status = derived.status
          task.history.push({ at, status: derived.status, text: `Moved to ${STATUS_LABEL[derived.status]} by Claude` })
          delete task.doneAt
        }
        task.updatedAt = at
        delete session.manualMoveAt
        delete session.repliedAt
        session.lastActivityAt = tr.lastActivityAt
        if (derived.status === 'waiting') {
          session.question = derived.question
          if (asked) session.askedAt = at
        } else {
          delete session.question
          delete session.askedAt
        }
        if (derived.status === 'review') session.finalText = derived.finalText
        else delete session.finalText
        // Archived projects are followed quietly (Q-039).
        if (isArchived(draft, task)) continue
        if (asked) events.push({ kind: 'question', taskId: task.id, askedAt: at })
        if (finished) events.push({ kind: 'finished', taskId: task.id, at })
      }
    })
    return events
  }

  async function observe(task: Followed, at: number) {
    try {
      const file = await findTranscript(task.session.cliSessionId, home)
      if (!file) return undefined
      const info = await readTranscriptTail(file)
      return { task, info, derived: deriveStatus({ transcript: info, background: task.session.kind === 'background', hook: hooks?.latest(task.session.cliSessionId) }, at) }
    } catch (e) {
      log(`Command Center could not read the session of task ${task.id}: ${(e as Error).message}`)
    }
  }

  // ---- hooks (R-CL-27, ADR-009) ----

  /** Whether a pending launch waits in the folder this session started in and its desktop record is not read yet. */
  function awaitingRecord(sessionId: string): boolean {
    const start = hooks?.starts().find((h) => h.sessionId === sessionId)
    if (!start || recordIds.has(sessionId)) return false
    return store.get().tasks.some((t) => t.session?.kind === 'desktop' && t.session.launch && !t.session.cliSessionId && sameFolder(t.session.folder, start.cwd))
  }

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

  async function pollOnce() {
    const at = now()
    try {
      await link(at)
      const seen = (await Promise.all(store.get().tasks.filter(isFollowed).map((t) => observe(t, at)))).filter((s) => s !== undefined)
      noteSilence(seen, at)
      const transitions = seen.flatMap(({ task, info, derived }) => transition(task, info, derived) ?? [])
      const events = transitions.length ? write(transitions, at) : []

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
    async hookEvent(sessionId) {
      await run()
      // One wait at a time per session: a storm of events must not queue up more reads.
      if (waiting.has(sessionId)) return
      waiting.add(sessionId)
      try {
        for (let i = 0; i < HOOK_RETRIES && awaitingRecord(sessionId); i++) {
          await wait(HOOK_RETRY_MS)
          await run()
        }
      } finally {
        waiting.delete(sessionId)
      }
    },
    async stop() {
      clearInterval(timer)
      timer = undefined
      await inflight
    },
  }
}
