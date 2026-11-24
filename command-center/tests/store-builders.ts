import type { ClaudeSession, Project, Store, Task } from '../shared/model.ts'

/** Store builders shared by the counts unit tests and their perf test (T02.07, T01.10). */
export const DAY = 24 * 60 * 60_000
export const NOW = new Date(2026, 9, 20, 9, 0).getTime()
export const TODAY = new Date(NOW)

let seq = 0
export const task = (over: Partial<Task> = {}): Task => {
  seq++
  const t: Task = {
    id: `t${seq}`,
    title: `Task ${seq}`,
    details: '',
    status: 'pending',
    priority: 'none',
    order: seq * 1024,
    createdAt: NOW - DAY,
    updatedAt: NOW - DAY,
    history: [],
    rev: 1,
    ...over,
  }
  if (t.status === 'done' && !('doneAt' in over)) t.doneAt = NOW - DAY
  return t
}

export const project = (id: string, over: Partial<Project> = {}): Project => ({
  id,
  name: id,
  color: 'cobalt',
  folder: `C:\\fixtures\\${id}`,
  createdAt: NOW - 30 * DAY,
  rev: 1,
  ...over,
})

let sessionSeq = 0
/** A Claude session record; `owner` and `state` are the fields a test usually sets. */
export const claudeSession = (over: Partial<ClaudeSession> = {}): ClaudeSession => {
  sessionSeq++
  return {
    id: `s${sessionSeq}`,
    claudeSessionId: `c${sessionSeq}`,
    owner: { kind: 'general' },
    cwd: 'C:/fixtures/x',
    title: `Session ${sessionSeq}`,
    view: 'chat',
    permissionMode: 'default',
    state: 'idle',
    createdAt: NOW - DAY,
    updatedAt: NOW - DAY,
    rev: 1,
    ...over,
  }
}

export const store = (projects: Project[], tasks: Task[]): Store => ({
  schemaVersion: 5,
  projects,
  tasks,
  sessions: [],
  notebooks: [],
  deletedFolders: [],
  pendingDeletes: [],
  settings: { openIn: 'desktop', terminal: 'wt', assistantModel: 'sonnet', theme: 'system' },
  meta: {},
})
