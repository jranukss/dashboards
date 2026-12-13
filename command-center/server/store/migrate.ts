/**
 * Opening older files (R-DATA-6, ADR-002, architecture §3). `migrate` takes whatever was read from
 * disk and returns a schema-6 store. Each step is a pure `vN → vN+1` function keyed by the version it
 * starts from; the POC's `store.json` has no `schemaVersion` and enters at step 3. Seed data never
 * comes along (R-DATA-8), and nothing here touches the disk.
 */
import type { ClaudeSession, HistoryEntry, Notebook, NotebookChat, NotebookEntry, Priority, Project, ProjectColor, Status, Store, Task, TaskChat, TaskSession } from '../../shared/model.ts'
import { SYSTEM_ACCOUNT } from '../../shared/accounts.ts'
import { renumber } from '../../shared/order.ts'
import { isAlive } from '../host/processes.ts'

export const CURRENT_VERSION = 6

/** The file is not a store Command Center can open. Its message never quotes the file's content. */
export class StoreFormatError extends Error {}

type Obj = Record<string, unknown>

/** The POC's palette (src/state/seed.ts) against the v1 colour names, for mapping a project's hex. */
const PALETTE: Record<ProjectColor, readonly number[]> = {
  cobalt: [0x2b, 0x59, 0xd9],
  violet: [0x7a, 0x4f, 0xd6],
  green: [0x1c, 0x8a, 0x57],
  amber: [0xe0, 0x7a, 0x12],
  rose: [0xc2, 0x41, 0x7a],
  teal: [0x0e, 0x8a, 0x9a],
}

/** The palette colour nearest to `hex`; cobalt when it isn't a hex colour. */
function colorName(hex: unknown): ProjectColor {
  const m = typeof hex === 'string' ? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) : null
  if (!m) return 'cobalt'
  const rgb = [m[1], m[2], m[3]].map((h) => parseInt(h, 16))
  const distance = (name: ProjectColor) => PALETTE[name].reduce((sum, c, i) => sum + (c - rgb[i]) ** 2, 0)
  return (Object.keys(PALETTE) as ProjectColor[]).reduce((best, name) => (distance(name) < distance(best) ? name : best))
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => typeof x === 'object' && x !== null) : [])

const STATUSES: Record<string, Status> = { pending: 'pending', in_progress: 'progress', progress: 'progress', waiting: 'waiting', review: 'review', done: 'done' }
const status = (v: unknown): Status => STATUSES[str(v)] ?? 'pending'
const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high']
const priority = (v: unknown): Priority => PRIORITIES.find((p) => p === v) ?? 'none'

function project(p: Obj): Project {
  const out: Project = { id: str(p.id), name: str(p.name), color: colorName(p.color), folder: str(p.folder), createdAt: num(p.createdAt) ?? 0, rev: 1 }
  const closedAt = num(p.closedAt)
  if (closedAt !== undefined) out.closedAt = closedAt
  return out
}

/** A v4 file's session: `desktop` is a kind only v4 knows, which `retireDesktop` turns into an app session on load (T18.03). */
type V4Session = Omit<TaskSession, 'kind'> & { kind: TaskSession['kind'] | 'desktop' }

/** A real run becomes a `TaskSession`. Simulated sessions and terminal runs end here, with no session. */
function session(s: unknown, folder: string): V4Session | undefined {
  if (typeof s !== 'object' || s === null) return undefined
  const o = s as Obj
  if (o.real !== true || (o.mode !== 'desktop' && o.mode !== 'background') || !folder) return undefined
  const out: V4Session = { kind: o.mode, folder, prompt: str(o.prompt), startedAt: num(o.startedAt) ?? 0 }
  if (str(o.id)) out.cliSessionId = str(o.id)
  if (str(o.model)) out.model = str(o.model)
  if (num(o.lastActivityAt) !== undefined) out.lastActivityAt = num(o.lastActivityAt)
  if (str(o.question)) out.question = str(o.question)
  if (str(o.lastText)) out.finalText = str(o.lastText)
  return out
}

function chat(c: unknown): TaskChat | undefined {
  if (typeof c !== 'object' || c === null) return undefined
  const o = c as Obj
  return {
    sessionId: str(o.sessionId),
    startedAt: num(o.startedAt) ?? 0,
    messages: list(o.messages).map((m) => ({ from: m.role === 'claude' ? 'claude' : 'you', text: str(m.text), at: num(m.at) ?? 0 })),
  }
}

/** The POC's on-screen rule (src/lib/order.ts): the dragged `order`, else Done by recency, else creation. */
const pocOrder = (poc: Obj, t: Task) => num(poc.order) ?? (t.status === 'done' ? -t.updatedAt : t.createdAt)

function tasks(rows: Obj[], projects: Map<string, Project>): Task[] {
  const mapped = rows.map((o) => {
    const projectId = str(o.projectId) || undefined
    const st = status(o.status)
    const createdAt = num(o.createdAt) ?? 0
    const updatedAt = num(o.updatedAt) ?? createdAt
    const t: Task = {
      id: str(o.id),
      title: str(o.title),
      details: str(o.description ?? o.details),
      status: st,
      priority: priority(o.priority),
      order: 0,
      createdAt,
      updatedAt,
      history: list(o.history).map((h): HistoryEntry => ({ at: num(h.at) ?? 0, status: status(h.status), text: str(h.text) })),
      rev: 1,
    }
    if (projectId) t.projectId = projectId
    if (str(o.due)) t.due = str(o.due)
    if (st === 'done') t.doneAt = updatedAt
    const s = session(o.session, projects.get(projectId ?? '')?.folder ?? '')
    if (s) t.session = s as TaskSession
    const c = chat(o.chat)
    if (c) t.chat = c
    return { t, order: pocOrder(o, t) }
  })
  // Epoch-millisecond orders would leave no float precision for midpoints: each lane is renumbered.
  const lanes = new Map<string, typeof mapped>()
  for (const m of mapped) {
    const key = `${m.t.projectId ?? ''}\u0000${m.t.status}`
    lanes.set(key, [...(lanes.get(key) ?? []), m])
  }
  for (const members of lanes.values()) {
    const sorted = [...members].sort((a, b) => a.order - b.order)
    const orders = renumber(sorted.map((m) => m.order))
    sorted.forEach((m, i) => void (m.t.order = orders[i]))
  }
  return mapped.map((m) => m.t)
}

function notebook(nb: Obj, now: number): Notebook {
  const entries: NotebookEntry[] = list(nb.entries).map((e) => ({ id: str(e.id), clientId: str(e.clientId), text: str(e.text), raw: str(e.raw, str(e.text)), at: num(e.at) ?? 0, cycle: str(e.cycle) }))
  const out: Notebook = {
    id: 'weekly-sync',
    name: str(nb.name, 'Weekly sync notes'),
    dueWeekday: 2,
    clients: list(nb.clients).map((c) => (c.archived === true ? { id: str(c.id), name: str(c.name), removedAt: now } : { id: str(c.id), name: str(c.name) })),
    instructions: str(nb.instructions),
    entries,
  }
  if (typeof nb.chat === 'object' && nb.chat !== null) {
    const o = nb.chat as Obj
    const messages: NotebookChat['messages'] = list(o.messages).map((m) => {
      const msg: NotebookChat['messages'][number] = { from: m.role === 'claude' ? 'assistant' : 'you', text: str(m.text), at: num(m.at) ?? 0 }
      if (Array.isArray(m.filed)) msg.filed = m.filed.filter((x): x is string => typeof x === 'string')
      return msg
    })
    out.chat = { cycle: str(o.cycle), sessionId: str(o.sessionId), messages }
  }
  return out
}

/** POC (no `schemaVersion`) → 4 (a store-shaped object without `sessions`; the next step adds them). `now` dates what the POC didn't (a removed client). */
function fromPoc(raw: Obj, now: number): Obj {
  const projects = list(raw.projects).map(project)
  return {
    schemaVersion: 4,
    projects,
    tasks: tasks(list(raw.tasks), new Map(projects.map((p) => [p.id, p]))),
    notebooks: list(raw.notebooks).map((nb) => notebook(nb, now)),
    deletedFolders: Array.isArray(raw.ignoredFolders) ? raw.ignoredFolders.filter((x): x is string => typeof x === 'string') : [],
    pendingDeletes: [],
    settings: { assistantModel: 'opus', theme: 'system' },
    meta: {},
  }
}

/** The task session fields that stay on the task once a record holds the run (v2 architecture §4). */
const KEPT_ON_TASK = ['question', 'askedAt', 'finalText', 'stopped', 'manualMoveAt'] as const

/** The record for a linked background session. Progress counts as working only while its process is still there. */
function sessionRecord(task: Obj, s: Obj, alive: (pid: number) => boolean): ClaudeSession {
  const taskStatus = status(task.status)
  const pid = num(s.pid)
  const startedAt = num(s.startedAt) ?? 0
  const rec: ClaudeSession = {
    id: `s-${str(task.id)}`,
    claudeSessionId: str(s.cliSessionId),
    owner: { kind: 'task', taskId: str(task.id) },
    cwd: str(s.folder),
    title: str(task.title),
    view: 'chat',
    permissionMode: s.permissionMode === 'auto' ? 'auto' : 'acceptEdits',
    state: taskStatus === 'waiting' ? 'waiting' : taskStatus === 'progress' && pid !== undefined && alive(pid) ? 'working' : 'idle',
    createdAt: startedAt,
    updatedAt: num(s.lastActivityAt) ?? startedAt,
    rev: 1,
    accountId: SYSTEM_ACCOUNT,
  }
  if (str(s.model)) rec.model = str(s.model)
  if (str(s.question)) rec.question = str(s.question)
  if (str(s.finalText)) rec.finalText = str(s.finalText)
  if (typeof s.failed === 'object' && s.failed !== null && str((s.failed as Obj).reason)) rec.error = str((s.failed as Obj).reason)
  if (pid !== undefined) rec.pid = pid
  if (num(s.lastActivityAt) !== undefined) rec.lastActivityAt = num(s.lastActivityAt)
  return rec
}

/** The task's side of a session record: where it points, and what stays on the task. */
function linkedSession(rec: ClaudeSession, s: Obj): Obj {
  const linked: Obj = { kind: 'app', appSessionId: rec.id, folder: s.folder, prompt: s.prompt, startedAt: s.startedAt }
  for (const key of KEPT_ON_TASK) if (s[key] !== undefined) linked[key] = s[key]
  return linked
}

/** 4 → 5: linked background sessions become `ClaudeSession` records and their tasks point at them. Everything else is carried over as it is. */
function v4ToV5(raw: Obj, alive: (pid: number) => boolean): Obj {
  const sessions: ClaudeSession[] = []
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).map((t: unknown) => {
    const task = t as Obj
    const s = task.session as Obj | undefined
    if (typeof s !== 'object' || s === null || s.kind !== 'background' || !str(s.cliSessionId)) return t
    const rec = sessionRecord(task, s, alive)
    sessions.push(rec)
    return { ...task, session: linkedSession(rec, s) }
  })
  return { ...raw, schemaVersion: 5, tasks, sessions }
}

/** 5 → 6 (T21.01): every session, and every one waiting in a pending delete, runs on System default, the only login there was. Nothing else changes. */
function v5ToV6(raw: Obj): Obj {
  const onSystem = (rec: unknown) => ({ ...(rec as Obj), accountId: SYSTEM_ACCOUNT })
  const sessions = Array.isArray(raw.sessions) ? raw.sessions.map(onSystem) : []
  const pendingDeletes = (Array.isArray(raw.pendingDeletes) ? raw.pendingDeletes : []).map((d: unknown) => {
    const pending = d as Obj
    return Array.isArray(pending.sessions) ? { ...pending, sessions: pending.sessions.map(onSystem) } : d
  })
  return { ...raw, schemaVersion: 6, sessions, ...(Array.isArray(raw.pendingDeletes) && { pendingDeletes }) }
}

/** C-HIST-1 and C-HIST-2 (product/v2/copy.md): what a retired Claude desktop link leaves in the task's history. */
export const HIST_LAUNCH_CANCELLED = 'Claude desktop launch cancelled: Claude now runs inside Command Center'
export const HIST_MOVED_IN = 'Conversation moved from Claude desktop. It continues here.'

/** Settings fields no version reads any more; a load drops them. */
const RETIRED_SETTINGS = ['openIn', 'terminal']

/**
 * TQ-009 A (T18.03), run on every load: a task v1 linked to a Claude desktop session continues in the app. With a `cliSessionId` it gets an
 * app session record (`claude --resume` continues it) and C-HIST-2; a launch that never found its session is dropped, so the card offers Start
 * in Claude, with C-HIST-1. A store with nothing to retire comes back as it is, so running this twice changes nothing. The `settings.openIn`
 * choice between the desktop app and a terminal is gone too, and so is `settings.terminal` (T18.04: the in-app terminal replaces Windows Terminal and cmd).
 */
function retireDesktop(raw: Obj, now: number): Obj {
  const sessions = Array.isArray(raw.sessions) ? [...(raw.sessions as ClaudeSession[])] : []
  let retired = false
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).map((t: unknown) => {
    const task = t as Obj
    const s = task.session as Obj | undefined
    if (typeof s !== 'object' || s === null || s.kind !== 'desktop') return t
    retired = true
    const history = (text: string) => [...(Array.isArray(task.history) ? task.history : []), { at: now, status: status(task.status), text }]
    if (!str(s.cliSessionId)) {
      const { session: _launch, ...rest } = task
      return { ...rest, history: history(HIST_LAUNCH_CANCELLED) }
    }
    const rec = sessionRecord(task, s, () => false)
    sessions.push(rec)
    return { ...task, history: history(HIST_MOVED_IN), session: linkedSession(rec, s) }
  })
  const settings = typeof raw.settings === 'object' && raw.settings !== null ? { ...(raw.settings as Obj) } : undefined
  const gone = settings ? RETIRED_SETTINGS.filter((field) => field in settings) : []
  for (const field of gone) delete settings![field]
  if (!retired && !gone.length) return raw
  return { ...raw, tasks, sessions, ...(settings && { settings }) }
}

/** Steps keyed by the version they start from. 3 stands for the POC's file, which has no version. */
const STEPS: Record<number, (raw: Obj, now: number, alive: (pid: number) => boolean) => Obj> = {
  3: (raw, now) => fromPoc(raw, now),
  4: (raw, _now, alive) => v4ToV5(raw, alive),
  5: (raw) => v5ToV6(raw),
}

/** Whether `raw` is the POC's `data/store.json`: projects and tasks, no `schemaVersion`. */
export const isPocStore = (raw: unknown): boolean =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw) && (raw as Obj).schemaVersion === undefined && Array.isArray((raw as Obj).projects) && Array.isArray((raw as Obj).tasks)

/**
 * Brings a parsed file up to the current schema. A current store comes back as it is, so migrating
 * twice changes nothing. Throws `StoreFormatError` for anything else, and refuses (plain `Error`) a newer version rather than guess.
 */
export function migrate(raw: unknown, now = Date.now(), alive: (pid: number) => boolean = isAlive): Store {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new StoreFormatError('cc-store.json is not a store')
  const poc = isPocStore(raw)
  let version = poc ? 3 : (raw as Obj).schemaVersion
  if (typeof version === 'number' && version > CURRENT_VERSION) throw new Error(`cc-store.json was saved by a newer Command Center (schemaVersion ${version})`)
  if (typeof version !== 'number' || !Number.isInteger(version) || version < (poc ? 3 : 4))
    throw new StoreFormatError(`cc-store.json is not a schema-4 store (schemaVersion ${JSON.stringify(version)})`)
  let current = raw as Obj
  while (version < CURRENT_VERSION) {
    current = STEPS[version](current, now, alive)
    version++
  }
  return retireDesktop(current, now) as unknown as Store
}
