/**
 * The stored model, shared by client and server (architecture §3, schemaVersion 6).
 * Ids and text are strings; timestamps are epoch milliseconds; dates are local YYYY-MM-DD.
 */

export type Status = 'pending' | 'progress' | 'waiting' | 'review' | 'done'
export type Priority = 'none' | 'low' | 'medium' | 'high'
export type ProjectColor = 'cobalt' | 'violet' | 'green' | 'amber' | 'rose' | 'teal'

export interface Store {
  schemaVersion: 6
  projects: Project[]
  tasks: Task[]
  /** Claude sessions run by the app: a task's, a project's or a general conversation's (ADR-016). */
  sessions: ClaudeSession[]
  notebooks: Notebook[]
  /** Canonical folder paths, compared per R-OS-12 (R-PROJ-3). */
  deletedFolders: string[]
  /** Project, task, session and note deletes whose Undo toast still shows. */
  pendingDeletes: PendingDelete[]
  settings: Settings
  calendar?: CalendarCache
  meta: { hooks?: HooksRecord; accountHooks?: Record<string, HooksRecord>; hooksNoticeClosed?: boolean; lastProjectId?: string; importedPocAt?: number; importedV1?: ImportedV1 }
}

/** The one-time copy of v1's data (T14.04): where from, when, and the hash of the v1 file that was copied. */
export interface ImportedV1 {
  from: string
  at: number
  sha256: string
}

export interface Project {
  id: string
  name: string
  color: ProjectColor
  folder: string
  createdAt: number
  /** Set while the project is archived. */
  closedAt?: number
  allowCommands?: boolean
  /** The Claude account its new sessions run on; unset follows `settings.defaultAccountId` (R-ACC-3). */
  accountId?: string
  rev: number
}

export interface HistoryEntry {
  at: number
  status: Status
  text: string
}

export interface Task {
  id: string
  /** Missing for general tasks. */
  projectId?: string
  title: string
  details: string
  status: Status
  priority: Priority
  /** YYYY-MM-DD */
  due?: string
  order: number
  createdAt: number
  updatedAt: number
  /** Set when the task enters Done, cleared when it leaves (Q-005). */
  doneAt?: number
  history: HistoryEntry[]
  session?: TaskSession
  chat?: TaskChat
  rev: number
}

export interface TaskSession {
  kind: 'background' | 'app'
  folder: string
  prompt: string
  startedAt: number
  /** `kind: 'app'`: the `ClaudeSession` that runs this task's work. */
  appSessionId?: string
  /** The account this session runs on, written when it is created (R-ACC-4). */
  accountId?: string
  /** R-CL-12 */
  cliSessionId?: string
  permissionMode?: 'acceptEdits' | 'auto'
  model?: string
  pid?: number
  /** When the process now recorded in `pid` was started, once it is not the first run: a reply starts a new process (T07.06). */
  runStartedAt?: number
  /** R-CL-34, Q-008, Q-038 */
  stopped?: { by: 'you' | 'archive' | 'delete' | 'helper-restart' | 'helper-stop'; at: number }
  /** Q-004: a manual move sticks until activity after this. */
  manualMoveAt?: number
  lastActivityAt?: number
  question?: string
  askedAt?: number
  /** When a background reply was saved (BUG-078): until the transcript shows activity after it, its old question is not read again. */
  repliedAt?: number
  finalText?: string
  /** A background run that ended with an error on its own (T07.07). Starting again, or a reply, clears it; an older save has none. */
  failed?: { at: number; reason: string; exitCode: number | null }
}

/**
 * One Stop and switch (T17.07): Command Center's own record that the interrupt marker the CLI wrote between `at` and `until` is
 * not Juan's Stop, and which requests the switch cancelled. The transcript is never written (R-DATA-2).
 */
export interface SwitchMark {
  at: number
  until: number
  from: 'chat' | 'terminal'
  to: 'chat' | 'terminal'
  cancelled?: { promptKind: 'permission' | 'question' | 'plan'; line: string; at: number }[]
}

/** A Claude Code session the app runs (v2 architecture §4). `claudeSessionId` is Claude Code's own id. */
export interface ClaudeSession {
  id: string
  claudeSessionId: string
  /** The account it runs on, fixed when it is created and used on every launch (R-ACC-4); `system` is Juan's own `~/.claude` login. */
  accountId: string
  owner: { kind: 'task'; taskId: string } | { kind: 'project'; projectId: string } | { kind: 'general' }
  cwd: string
  title: string
  /** The view it last ran in. */
  view: 'chat' | 'terminal'
  permissionMode: 'default' | 'acceptEdits' | 'auto' | 'plan'
  model?: string
  /** General conversations: only the read-only tools (R-CL-41). */
  readOnly?: boolean
  /** Coarse, and kept across a restart. */
  state: 'idle' | 'working' | 'waiting' | 'stopped' | 'failed'
  question?: string
  /** What the oldest pending request is while `waiting`, so Home tags it Permission or Question (a plan is a permission); goes with `question`. */
  asking?: 'permission' | 'question' | 'plan'
  finalText?: string
  error?: string
  pid?: number
  pidStartedAt?: number
  /**
   * Why Command Center stopped this session while it was working or waiting, until Juan's next message starts a turn.
   * `request` is the line of the request that was pending (C-PERM-13 is drawn from it). T20.03 writes `helper-stop`.
   */
  stopped?: { by: 'archive' | 'delete' | 'helper-restart' | 'helper-stop'; at: number; request?: string }
  /** The last 20 forced switches, oldest first; a save from before T17.07 has none. */
  switches?: SwitchMark[]
  createdAt: number
  updatedAt: number
  lastActivityAt?: number
  rev: number
}

export interface TaskChat {
  sessionId: string
  startedAt: number
  messages: { from: 'you' | 'claude'; text: string; at: number; failed?: boolean }[]
}

export interface NotebookClient {
  id: string
  name: string
  removedAt?: number
}

export interface NotebookEntry {
  id: string
  clientId: string
  text: string
  raw: string
  at: number
  /** The week's due day, YYYY-MM-DD. */
  cycle: string
}

export interface NotebookChat {
  cycle: string
  sessionId: string
  messages: { from: 'you' | 'assistant'; text: string; at: number; filed?: string[]; undone?: string[]; failed?: boolean }[]
}

export interface Notebook {
  id: 'weekly-sync'
  name: string
  dueWeekday: 2
  clients: NotebookClient[]
  instructions: string
  entries: NotebookEntry[]
  chat?: NotebookChat
}

/** A Claude account Juan added: its home lives under the data folder, and no credential is ever stored here (R-ACC-2, R-ACC-9). */
export interface ClaudeAccount {
  /** `[a-z0-9-]{8,40}`; names the account's home folder. */
  id: string
  label: string
  email?: string
  orgName?: string
  orgId?: string
  addedAt: number
  signedIn: 'yes' | 'no' | 'unknown'
  checkedAt?: number
}

export interface Settings {
  assistantModel: 'opus' | 'sonnet' | 'haiku'
  theme: 'system' | 'light' | 'dark'
  notifications?: 'on' | 'off'
  /** The accounts Juan added; System default is always there and is not listed (R-ACC-1). */
  claudeAccounts?: ClaudeAccount[]
  /** The account for projects without one and for general conversations; unset is System default (R-ACC-3). */
  defaultAccountId?: string
}

/** A delete whose Undo toast still shows. */
export interface PendingDelete {
  id: string
  kind: 'task' | 'project' | 'entry' | 'session'
  recordId: string
  connId?: string
  at: number
  /** A deleted task as it was, out of `tasks` until Undo puts it back. */
  record?: Task
  /** A deleted project and the tasks it took with it. */
  project?: Project
  tasks?: Task[]
  /** The Claude sessions that went with the deleted task or project. */
  sessions?: ClaudeSession[]
  /** A deleted weekly sync note. */
  entry?: NotebookEntry
}

/** The cached result of the calendar call. Filled in by T09.04. */
export interface CalendarCache {
  events: { title: string; start: number; end: number; joinUrl?: string; meta?: string }[]
  fetchedAt?: number
  lastError?: string
  state: 'ok' | 'stale' | 'unavailable' | 'disconnected'
}

/** What the hooks installer last did. Filled in by T12.03 and T12.04. */
export interface HooksRecord {
  state: 'installed' | 'removed' | 'failed'
  at: number
  path?: string
  reason?: string
  lastEventAt?: number
  /** Set while a Claude session ran with no hook event from it: the time of the last event (or of the install) that Settings shows as "no events received since". */
  noEventsSince?: number
  /** What Command Center created in settings.json, so a removal only deletes containers it made (R-CL-27). */
  created?: { hooks: boolean; events: string[] }
}

/** One Claude home's hooks, as `GET /api/hooks` lists it (T21.04): System default (`system`) and each account. `not-installed` is a home the installer has no record for yet. */
export interface HooksHome {
  accountId: string
  home: string
  state: HooksRecord['state'] | 'not-installed'
  reason?: string
}
