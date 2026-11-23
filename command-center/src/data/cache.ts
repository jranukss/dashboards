/**
 * The page's copy of the server's data (ADR-012, architecture §6). `GET /api/state` fills it, the event
 * stream (`GET /api/events`) keeps it current, and components read it through `useSyncExternalStore`
 * hooks over indexes that change one lane at a time, so nothing a card or tile reads is rebuilt when a
 * different task changes (R-Q-4).
 *
 * Two copies of every record are kept: what the server last said (`confirmed`) and what the page shows
 * (`view`), which is `confirmed` with the commands still on their way laid on top (optimistic updates).
 * A reply, a conflict or an event changes `confirmed` and re-lays what is still pending, so a message
 * arriving out of order never leaves a stale value on screen.
 */
import { useSyncExternalStore } from 'react'
import type { StoreFields } from '../../shared/commands.ts'
import { isRecentDone } from '../../shared/counts.ts'
import type { Scope } from '../../shared/counts.ts'
import type { ClaudeSession, Project, Status, Store, Task } from '../../shared/model.ts'
import { STATUSES } from '../../shared/status.ts'
import { fetchState } from './api.ts'

export type Connection = 'connecting' | 'connected' | 'unreachable'

/** A board's tasks: one project's, or the general tasks. */
export type LaneScope = 'general' | { projectId: string }

/** What a command or an event tells the cache about the records. */
export interface Records {
  tasks?: readonly Task[]
  projects?: readonly Project[]
  deletedTasks?: readonly string[]
  deletedProjects?: readonly string[]
  sessions?: readonly ClaudeSession[]
  deletedSessions?: readonly string[]
  fields?: StoreFields
}

/** The `changes` message of the event stream: a server `StoreChange`. */
interface Change {
  rev: number
  projects: Project[]
  tasks: Task[]
  sessions?: ClaudeSession[]
  deleted: { projects: string[]; tasks: string[]; sessions?: string[] }
  fields: StoreFields
}

/** A command applied locally while it is on its way to the server. */
export type Op =
  | { kind: 'task'; id: string; apply: (task: Task | undefined) => Task | undefined }
  | { kind: 'project'; id: string; apply: (project: Project | undefined) => Project | undefined }

/** Reconnect waits (R-DATA-4): 1, 2, 5, then every 10 seconds. */
export const BACKOFF_MS: readonly number[] = [1000, 2000, 5000, 10_000]

/** The server sends a heartbeat every 15 s; this long without any message counts as lost (AC 3: within 20 s). */
export const SILENCE_MS = 20_000

const EMPTY: readonly never[] = []
const laneKey = (projectId: string | undefined, status: Status) => `${projectId ?? 'general'}|${status}`
const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

/** Open task counts for the sidebar; a project without open tasks has no entry. */
export interface OpenCounts {
  general: number
  byProject: Readonly<Record<string, number>>
}

export interface DueBadge {
  count: number
  overdue: boolean
}

interface ProjectLists {
  active: readonly Project[]
  archived: readonly Project[]
}

function createCache() {
  const confirmedTasks = new Map<string, Task>()
  const confirmedProjects = new Map<string, Project>()
  const viewTasks = new Map<string, Task>()
  const viewProjects = new Map<string, Project>()
  // Sessions have no optimistic layer: the server is the only writer, so what it said is what shows.
  const confirmedSessions = new Map<string, ClaudeSession>()
  const lanes = new Map<string, readonly Task[]>()
  const ops = new Map<number, Op>()
  const listeners = new Set<() => void>()
  const liveListeners = new Set<(message: Record<string, unknown>) => void>()
  const eventListeners = new Set<(message: Record<string, unknown>) => void>()
  const repliedListeners = new Set<(message: Record<string, unknown>) => void>()
  const chatListeners = new Set<(message: Record<string, unknown>) => void>()
  const derived = new Map<string, unknown>()
  const recentDone = new WeakMap<readonly Task[], { minute: number; result: readonly Task[] }>()

  let fields: Partial<Omit<Store, 'projects' | 'tasks'>> = {}
  let projectLists: ProjectLists = { active: EMPTY, archived: EMPTY }
  let sessionList: readonly ClaudeSession[] = EMPTY
  let nextOp = 1
  let serverRev = -1
  let loaded = false
  let loadedAt: number | undefined
  let connection: Connection = 'connecting'
  let connId: string | undefined
  let source: EventSource | undefined
  let silence: ReturnType<typeof setTimeout> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let syncing: Promise<void> | undefined
  let syncAgain = false
  let held: Change[] = []
  let listeningToWindow = false

  const emit = () => listeners.forEach((listener) => listener())

  // ---- records ----

  const effectiveTask = (id: string) => {
    let task = confirmedTasks.get(id)
    for (const op of ops.values()) if (op.kind === 'task' && op.id === id) task = op.apply(task)
    return task
  }

  const effectiveProject = (id: string) => {
    let project = confirmedProjects.get(id)
    for (const op of ops.values()) if (op.kind === 'project' && op.id === id) project = op.apply(project)
    return project
  }

  const setLane = (key: string, lane: readonly Task[]) => (lane.length ? lanes.set(key, lane) : lanes.delete(key))

  /** Puts the view of one task in step with `confirmed` plus pending commands; true when it changed. */
  function syncTask(id: string): boolean {
    const prev = viewTasks.get(id)
    const next = effectiveTask(id)
    if (prev === next) return false
    if (next) viewTasks.set(id, next)
    else viewTasks.delete(id)
    const from = prev && laneKey(prev.projectId, prev.status)
    const to = next && laneKey(next.projectId, next.status)
    if (prev && next && from === to && prev.order === next.order) {
      lanes.set(to!, lanes.get(to!)!.map((t) => (t.id === id ? next : t)))
      return true
    }
    if (prev) setLane(from!, (lanes.get(from!) ?? EMPTY).filter((t) => t.id !== id))
    if (next) {
      const lane = lanes.get(to!) ?? EMPTY
      const at = lane.findIndex((t) => t.order > next.order)
      setLane(to!, at < 0 ? [...lane, next] : [...lane.slice(0, at), next, ...lane.slice(at)])
    }
    return true
  }

  function syncProject(id: string): boolean {
    const prev = viewProjects.get(id)
    const next = effectiveProject(id)
    if (prev === next) return false
    if (next) viewProjects.set(id, next)
    else viewProjects.delete(id)
    return true
  }

  function rebuildProjectLists() {
    const all = [...viewProjects.values()].sort(byName)
    projectLists = { active: all.filter((p) => p.closedAt === undefined), archived: all.filter((p) => p.closedAt !== undefined) }
  }

  /** Re-syncs the views of these records and tells subscribers once, if anything changed. */
  function touch(taskIds: Iterable<string>, projectIds: Iterable<string> = [], fieldsChanged = false, sessionsChanged = false) {
    let tasks = false
    let projects = false
    for (const id of taskIds) tasks = syncTask(id) || tasks
    for (const id of projectIds) projects = syncProject(id) || projects
    if (projects) rebuildProjectLists()
    if (sessionsChanged) sessionList = [...confirmedSessions.values()]
    if (tasks || projects) derived.clear()
    if (tasks || projects || fieldsChanged || sessionsChanged) emit()
  }

  /** True when a record from the server is newer than ours (a record's `rev` only goes up). */
  const newer = (known: { rev: number } | undefined, incoming: { rev: number }) => !known || incoming.rev > known.rev

  /** `settled` is a pending command that just ended; its record is re-synced with the others. */
  function applyRecords(records: Records, settled?: Op) {
    const taskIds = new Set<string>()
    const projectIds = new Set<string>()
    if (settled) (settled.kind === 'task' ? taskIds : projectIds).add(settled.id)
    for (const task of records.tasks ?? []) {
      if (!newer(confirmedTasks.get(task.id), task)) continue
      confirmedTasks.set(task.id, task)
      taskIds.add(task.id)
    }
    for (const project of records.projects ?? []) {
      if (!newer(confirmedProjects.get(project.id), project)) continue
      confirmedProjects.set(project.id, project)
      projectIds.add(project.id)
    }
    for (const id of records.deletedTasks ?? []) if (confirmedTasks.delete(id)) taskIds.add(id)
    for (const id of records.deletedProjects ?? []) if (confirmedProjects.delete(id)) projectIds.add(id)
    let sessionsChanged = false
    for (const session of records.sessions ?? []) {
      if (!newer(confirmedSessions.get(session.id), session)) continue
      confirmedSessions.set(session.id, session)
      sessionsChanged = true
    }
    for (const id of records.deletedSessions ?? []) sessionsChanged = confirmedSessions.delete(id) || sessionsChanged
    // The server sends `fields: {}` with every change: that is no change, and a new object would re-render every field reader.
    const fieldsChanged = !!records.fields && Object.keys(records.fields).length > 0
    if (fieldsChanged) fields = { ...fields, ...records.fields }
    touch(taskIds, projectIds, fieldsChanged, sessionsChanged)
  }

  /** Replaces everything with the server's state. A record that did not change keeps its object, so it does not re-render. */
  function replaceAll(store: Store) {
    const taskIds = new Set<string>()
    const projectIds = new Set<string>()
    const sessionIds = new Set<string>()
    const swap = <T extends { id: string }>(confirmed: Map<string, T>, incoming: readonly T[], changed: Set<string>) => {
      const ids = new Set(incoming.map((r) => r.id))
      for (const id of [...confirmed.keys()]) {
        if (ids.has(id)) continue
        confirmed.delete(id)
        changed.add(id)
      }
      for (const rec of incoming) {
        const known = confirmed.get(rec.id)
        if (known && JSON.stringify(known) === JSON.stringify(rec)) continue
        confirmed.set(rec.id, rec)
        changed.add(rec.id)
      }
    }
    swap(confirmedTasks, store.tasks, taskIds)
    swap(confirmedProjects, store.projects, projectIds)
    swap(confirmedSessions, store.sessions, sessionIds)
    const { projects: _projects, tasks: _tasks, sessions: _sessions, ...rest } = store
    fields = rest
    touch(taskIds, projectIds, true, sessionIds.size > 0)
  }

  // ---- changes from the event stream ----

  function applyChange(change: Change) {
    if (change.rev <= serverRev) return
    serverRev = change.rev
    loadedAt = Date.now()
    applyRecords({
      tasks: change.tasks,
      projects: change.projects,
      sessions: change.sessions,
      deletedTasks: change.deleted.tasks,
      deletedProjects: change.deleted.projects,
      deletedSessions: change.deleted.sessions,
      fields: change.fields,
    })
  }

  // ---- loading the state ----

  /** Fetches `GET /api/state` (one at a time; a request made meanwhile runs again after). Events that arrive meanwhile wait. */
  function sync(): Promise<void> {
    if (syncing) {
      syncAgain = true
      return syncing
    }
    syncing = (async () => {
      try {
        do {
          syncAgain = false
          const state = await fetchState()
          replaceAll(state.store)
          serverRev = state.rev
          loaded = true
          loadedAt = Date.now()
          failures = 0
          const waiting = held
          held = []
          waiting.forEach(applyChange)
          setConnection(source ? 'connected' : connection)
        } while (syncAgain)
      } catch {
        held = []
        lost()
      } finally {
        syncing = undefined
      }
    })()
    return syncing
  }

  // ---- the event stream ----

  function setConnection(next: Connection) {
    if (connection === next) return
    connection = next
    emit()
  }

  const parse = (event: Event) => JSON.parse((event as MessageEvent<string>).data) as Record<string, unknown>

  function watchSilence() {
    clearTimeout(silence)
    silence = setTimeout(lost, SILENCE_MS)
  }

  /** The stream broke or went quiet: say so, and try again after the next backoff wait. */
  function lost() {
    source?.close()
    source = undefined
    clearTimeout(silence)
    setConnection('unreachable')
    if (retry === undefined) retry = setTimeout(open, BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)])
    failures++
  }

  function open() {
    clearTimeout(retry)
    retry = undefined
    if (source) return
    // One stream per tab; browsers allow about 6 HTTP/1.1 connections per origin, so a 7th tab can stall its fetches.
    // The tab keeps its id: asking for it again lets the server keep this tab's pending deletes for a while.
    const stream = new EventSource(connId ? `/api/events?conn=${encodeURIComponent(connId)}` : '/api/events')
    source = stream
    watchSilence()
    stream.addEventListener('hello', (event) => {
      watchSilence()
      connId = String(parse(event).connId)
      void sync()
    })
    stream.addEventListener('heartbeat', watchSilence)
    stream.addEventListener('changes', (event) => {
      watchSilence()
      const change = parse(event) as unknown as Change
      if (syncing) held.push(change)
      else applyChange(change)
    })
    stream.addEventListener('reload', () => {
      watchSilence()
      void sync()
    })
    stream.addEventListener('live', (event) => {
      watchSilence()
      liveListeners.forEach((listener) => listener(parse(event)))
    })
    stream.addEventListener('event', (event) => {
      watchSilence()
      eventListeners.forEach((listener) => listener(parse(event)))
    })
    stream.addEventListener('replied', (event) => {
      watchSilence()
      repliedListeners.forEach((listener) => listener(parse(event)))
    })
    stream.addEventListener('chat', (event) => {
      watchSilence()
      chatListeners.forEach((listener) => listener(parse(event)))
    })
    stream.addEventListener('error', () => {
      if (source === stream) lost()
    })
  }

  /** The tab came back (R-DATA-4): fetch the state again, or reconnect now instead of waiting out the backoff. */
  function onFocus() {
    if (source) void sync()
    else open()
  }

  // ---- reading ----

  const memo = <T>(key: string, build: () => T): T => {
    if (!derived.has(key)) derived.set(key, build())
    return derived.get(key) as T
  }

  const minute = () => Math.floor(Date.now() / 60_000)

  function recentOnly(lane: readonly Task[]): readonly Task[] {
    const now = minute()
    const known = recentDone.get(lane)
    if (known?.minute === now) return known.result
    const kept = lane.filter((t) => isRecentDone(t, now * 60_000))
    const result = kept.length === lane.length ? lane : kept
    recentDone.set(lane, { minute: now, result })
    return result
  }

  function countsOf(scope: Scope): Record<Status, number> {
    const scopeName = scope === 'general' || scope === 'all' ? scope : scope.projectId
    return memo(`counts|${scopeName}|${minute()}`, () => {
      const keys = scope === 'all' ? ['general', ...projectLists.active.map((p) => p.id)] : [scopeName]
      const result = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
      for (const key of keys) {
        for (const status of STATUSES) {
          const lane = lanes.get(`${key}|${status}`) ?? EMPTY
          result[status] += status === 'done' ? recentOnly(lane).length : lane.length
        }
      }
      return result
    })
  }

  /** Open (not Done) tasks per active project and in General tasks: the sidebar counts, equal to `openCount`. */
  function openCounts(): OpenCounts {
    return memo('open', () => {
      const byProject: Record<string, number> = {}
      let general = 0
      for (const task of viewTasks.values()) {
        if (task.status === 'done') continue
        if (task.projectId === undefined) general++
        else byProject[task.projectId] = (byProject[task.projectId] ?? 0) + 1
      }
      return { general, byProject }
    })
  }

  /** Q-010: open tasks due on `today` (YYYY-MM-DD) or earlier, in General tasks and active projects; the same rule as `dueBadge`. */
  function dueBadge(today: string): DueBadge {
    return memo(`due|${today}`, () => {
      const active = new Set(projectLists.active.map((p) => p.id))
      let count = 0
      let overdue = false
      for (const task of viewTasks.values()) {
        if (task.status === 'done' || task.due === undefined || task.due > today) continue
        if (task.projectId !== undefined && !active.has(task.projectId)) continue
        count++
        if (task.due < today) overdue = true
      }
      return { count, overdue }
    })
  }

  return {
    // ---- for the hooks ----
    subscribe(listener: () => void) {
      listeners.add(listener)
      cache.connect()
      return () => void listeners.delete(listener)
    },
    projects: () => projectLists,
    project: (id: string) => viewProjects.get(id),
    task: (id: string) => viewTasks.get(id),
    session: (id: string) => confirmedSessions.get(id),
    /** Every Claude session, in the order the server first sent them; the array changes only when a session does. */
    sessions: () => sessionList,
    lane: (scope: LaneScope, status: Status, showOlder: boolean) => {
      const lane = lanes.get(laneKey(scope === 'general' ? undefined : scope.projectId, status)) ?? EMPTY
      return status === 'done' && !showOlder ? recentOnly(lane) : lane
    },
    counts: countsOf,
    openCounts,
    dueBadge,
    tasks: () => memo('tasks', () => [...viewTasks.values()]),
    connection: () => connection,
    loaded: () => loaded,
    /** When the page last got data from the server (epoch ms), or undefined before the first state. */
    loadedAt: () => loadedAt,
    /** Notebooks, settings, meta and the other top-level fields (everything but the two record lists). */
    fields: () => fields,

    // ---- for the commands ----
    /** This tab's connection id, kept across reconnects and sent as `x-cc-conn`, so a delete it makes ends with the tab, not with a blip. */
    connId: () => connId,
    /** Applies a command locally until the server answers; returns the handle `settle` and `rollback` take. */
    addOp(op: Op): number {
      const handle = nextOp++
      ops.set(handle, op)
      if (op.kind === 'task') touch([op.id])
      else touch([], [op.id])
      return handle
    },
    /** Drops the local copy of a command that was answered, and adopts the records of the answer in the same step. */
    settle(handle: number | undefined, records: Records = {}) {
      const op = handle === undefined ? undefined : ops.get(handle)
      if (handle !== undefined) ops.delete(handle)
      applyRecords(records, op)
    },

    /**
     * Adopts the record a create answered with, so the page it opens can read it before the `changes` event arrives. The same
     * rule as an event's records: a record that is not newer than the one held (the event came first) changes nothing.
     */
    settleSession(session: ClaudeSession) {
      applyRecords({ sessions: [session] })
    },

    // ---- life cycle ----
    /** Opens the event stream and loads the state. Safe to call again; the first hook subscription calls it. */
    connect() {
      if (!listeningToWindow && typeof window !== 'undefined') {
        window.addEventListener('focus', onFocus)
        listeningToWindow = true
      }
      if (!source && retry === undefined && typeof EventSource !== 'undefined') open()
    },
    /** Fetches the state again now. */
    refetch: sync,
    onLive(listener: (message: Record<string, unknown>) => void) {
      liveListeners.add(listener)
      return () => void liveListeners.delete(listener)
    },
    onEvent(listener: (message: Record<string, unknown>) => void) {
      eventListeners.add(listener)
      return () => void eventListeners.delete(listener)
    },
    /** Claude's reply in a general task's conversation was saved (`replied`, `{taskId, at}`). */
    onReplied(listener: (message: Record<string, unknown>) => void) {
      repliedListeners.add(listener)
      return () => void repliedListeners.delete(listener)
    },
    /** What a chat session changed in the last 50 ms (`chat`, `{sessionId, items?, live?, prompts?}`, T15.07). */
    onChat(listener: (message: Record<string, unknown>) => void) {
      chatListeners.add(listener)
      return () => void chatListeners.delete(listener)
    },
    /** Closes the stream and forgets everything, as at first load. For tests. */
    stop() {
      source?.close()
      source = undefined
      clearTimeout(silence)
      clearTimeout(retry)
      retry = undefined
      if (listeningToWindow) window.removeEventListener('focus', onFocus)
      listeningToWindow = false
      confirmedTasks.clear()
      confirmedProjects.clear()
      viewTasks.clear()
      viewProjects.clear()
      confirmedSessions.clear()
      sessionList = EMPTY
      lanes.clear()
      ops.clear()
      derived.clear()
      fields = {}
      projectLists = { active: EMPTY, archived: EMPTY }
      serverRev = -1
      loaded = false
      loadedAt = undefined
      connection = 'connecting'
      connId = undefined
      failures = 0
      held = []
      syncing = undefined
      syncAgain = false
      emit()
    },
  }
}

export const cache = createCache()

const useRead = <T>(select: () => T) => useSyncExternalStore(cache.subscribe, select)

/** Active and archived projects, each in name order (Q-027). */
export const useProjects = () => useRead(cache.projects)

export const useProject = (id: string | undefined): Project | undefined => useRead(() => (id === undefined ? undefined : cache.project(id)))

export const useTask = (id: string | undefined): Task | undefined => useRead(() => (id === undefined ? undefined : cache.task(id)))

/** One Claude session's record, or undefined when the page does not know it (not loaded yet, or deleted). */
export const useSession = (id: string): ClaudeSession | undefined => useRead(() => cache.session(id))

/** Every Claude session, for the lists and Home counts; the array keeps its identity until a session changes. */
export const useSessions = (): readonly ClaudeSession[] => useRead(cache.sessions)

/** One board lane, top to bottom. Done holds only the last 7 days unless `showOlder` (Q-005). */
export const useLane = (scope: LaneScope, status: Status, { showOlder = false } = {}): readonly Task[] =>
  useRead(() => cache.lane(scope, status, showOlder))

/** Tasks per status for a project, the general tasks or everything Home counts; the same numbers as `statusCounts`. */
export const useCounts = (scope: Scope): Record<Status, number> => useRead(() => cache.counts(scope))

/** Open tasks per active project and in General tasks (non-Done, any age). */
export const useOpenCounts = (): OpenCounts => useRead(cache.openCounts)

/** Every task the page knows, whatever its project or status: the Due dates page groups them with `dueGroups`. */
export const useTasks = (): readonly Task[] => useRead(cache.tasks)

/** The Due dates badge for `today` (YYYY-MM-DD): how many open tasks are due by then, and whether any is late. */
export const useDueBadge = (today: string): DueBadge => useRead(() => cache.dueBadge(today))

/** Settings, notebooks and the other top-level fields (everything but the two record lists). */
export const useFields = () => useRead(cache.fields)

/** Whether the event stream is up. `unreachable` drives the banner and disables saving (T04.03). */
export const useConnection = (): Connection => useRead(cache.connection)

/** When data last arrived from the server (epoch ms); undefined until the first state. */
export const useLoadedAt = (): number | undefined => useRead(cache.loadedAt)

/** False until the first state arrived. */
export const useLoaded = (): boolean => useRead(cache.loaded)
