export type Status = 'pending' | 'in_progress' | 'waiting' | 'review' | 'done'
export type Owner = 'you' | 'claude'
export type Priority = 'low' | 'medium' | 'high'
export type RunMode = 'desktop' | 'terminal' | 'background'

export interface Project {
  id: string
  name: string
  color: string
  /** The project's folder. Claude works here and reads its context files. May or may not be a Git repo. */
  folder?: string
  /**
   * Contents of CLAUDE.md in the project folder. Claude Code loads it at the start of every
   * conversation in that folder. Undefined means the folder has no CLAUDE.md yet.
   * The real app reads and writes the file on disk; the prototype keeps it here.
   */
  claudeMd?: string
  /** Set when the project is closed: hidden from the sidebar, Home and Due dates. Nothing is deleted. */
  closedAt?: number
}

/* ------------------------------------------------------------------ git */

export type ChecksState = 'running' | 'passing' | 'failing'
export type PrState = 'open' | 'merged' | 'closed'

export interface GitBranch {
  name: string
  taskId?: string
  ahead: number
  behind: number
  updatedAt: number
  /** Separate working folder, so Claude does not touch your checkout. */
  worktree?: string
}

export interface PullRequest {
  number: number
  title: string
  branch: string
  base: string
  taskId?: string
  state: PrState
  checks: ChecksState
  checksDoneAt?: number
  review: 'pending' | 'approved' | 'changes'
  createdAt: number
  updatedAt: number
  additions: number
  deletions: number
  files: number
}

export interface Commit {
  sha: string
  message: string
  at: number
  branch: string
  author: 'you' | 'claude'
}

/** What Command Center knows about a project's folder. In the real app this comes from `git` and `gh`. */
export interface GitState {
  isRepo: boolean
  defaultBranch: string
  currentBranch: string
  /** e.g. github.com/juan/client-portal */
  remote?: string
  dirtyFiles: number
  contextFiles: string[]
  branches: GitBranch[]
  prs: PullRequest[]
  commits: Commit[]
}

/** A Claude Code session linked to a task. In the real app this is read from ~/.claude. */
export interface ClaudeSession {
  id: string
  /** Branch Claude works on. Empty when the folder is not a Git repo. */
  branch: string
  worktree?: string
  /** Open a pull request when the work is finished. */
  openPr?: boolean
  model: string
  mode: RunMode
  prompt: string
  activity: string
  question?: string
  /** You saw the question; it stops asking for attention until Claude moves on. */
  viewed?: boolean
  startedAt: number
  lastActivityAt: number
  /** A real `claude` process started through the local API; its status comes from ~/.claude, not the simulator. */
  real?: boolean
  /** Claude's final message when the session finished (real sessions). */
  lastText?: string
  /** Simulation only: when the current turn ends. */
  turnEndsAt?: number
  /** Simulation only: how many questions Claude has asked in this session. */
  asked: number
  turns: number
  transcriptKb: number
}

export interface HistoryEntry {
  at: number
  status: Status
  text: string
}

export interface ChatMessage {
  role: 'you' | 'claude'
  text: string
  at: number
}

/**
 * A conversation with Claude about a task that has no project. In the real app the first message
 * runs `claude -p --session-id <id>` in the conversations folder and later ones `claude -p --resume <id>`,
 * so the session is kept on disk and can also be continued in a terminal with `claude --resume <id>`.
 */
export interface TaskChat {
  sessionId: string
  messages: ChatMessage[]
  startedAt: number
  /** Claude is writing a reply. */
  replying?: boolean
}

export interface Task {
  id: string
  /** Undefined for general tasks that do not belong to any project. */
  projectId?: string
  title: string
  description: string
  status: Status
  owner: Owner
  priority?: Priority
  due?: string
  createdAt: number
  updatedAt: number
  session?: ClaudeSession
  /** Pull request number in the project's repo. */
  pr?: number
  history: HistoryEntry[]
  chat?: TaskChat
  /** Position in its board column, set by dragging. See lib/order.ts for the default. */
  order?: number
}

export interface Meeting {
  id: string
  title: string
  start: number
  end: number
  attendees: number
  location: string
  joinUrl?: string
  projectId?: string
}

export const STATUS_ORDER: Status[] = ['pending', 'in_progress', 'waiting', 'review', 'done']

export const STATUS_LABEL: Record<Status, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  waiting: 'Waiting for you',
  review: 'In review',
  done: 'Done',
}

/* ------------------------------------------------------------ notebooks */

export interface NotebookClient {
  id: string
  name: string
  /** Removed from the list. Old notes still show under its name. */
  archived?: boolean
}

export interface NotebookEntry {
  id: string
  clientId: string
  /** Cleaned-up note as filed by the assistant (grammar fixed, one fact). */
  text: string
  /** What you actually typed, kept for reference. */
  raw?: string
  at: number
  /** Last day of the cycle it belongs to (YYYY-MM-DD), e.g. the Tuesday it is due. */
  cycle: string
}

export interface NotebookMessage {
  role: 'you' | 'claude'
  text: string
  at: number
  /** Notes this reply filed, so they can be shown and undone from the conversation. */
  filed?: string[]
}

/** The assistant conversation for one cycle. A new cycle starts a fresh session. */
export interface NotebookChat {
  cycle: string
  sessionId: string
  messages: NotebookMessage[]
  replying?: boolean
  /** Simulation only: things said that still need a client. */
  pending?: string[]
}

/**
 * A permanent place for one kind of notes, with an assistant that files what you tell it.
 * Real app: a folder under data/notebooks/<id>/ whose CLAUDE.md holds `instructions`; the assistant is
 * `claude -p --resume <session> --json-schema {reply, add[{client, text}]}` run in that folder.
 */
export interface Notebook {
  id: string
  name: string
  /** Day of the week the cycle ends and the notes are due (0 Sunday … 6 Saturday). */
  dueWeekday: number
  clients: NotebookClient[]
  /** How the assistant keeps these notes. Edited from the ⋯ menu. */
  instructions: string
  entries: NotebookEntry[]
  chat?: NotebookChat
}
