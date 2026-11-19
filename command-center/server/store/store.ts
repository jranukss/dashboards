/**
 * The one store the server owns (ADR-003, architecture §3). It is held in memory; every change goes
 * through `apply`, which bumps the `rev` of each record it changed, schedules a debounced save and
 * tells subscribers. A hand edit of the file replaces the memory copy and is announced as `reload`.
 */
import type { ClaudeSession, Project, Store as StoreData, Task } from '../../shared/model.ts'
import type { StoreBackend } from './backend.ts'
import { createSaveQueue } from './persist.ts'

export type StoreChange =
  | {
      type: 'changes'
      rev: number
      /** Projects, tasks and Claude sessions added or changed, with their new revs. */
      projects: Project[]
      tasks: Task[]
      sessions: ClaudeSession[]
      deleted: { projects: string[]; tasks: string[]; sessions: string[] }
      /** Every other top-level field that changed, with its new value. */
      fields: Partial<Omit<StoreData, 'projects' | 'tasks' | 'sessions'>>
    }
  | { type: 'reload'; rev: number }

export interface Store {
  /** The current data. Read it, never change it: changes go through `apply`. */
  get(): Readonly<StoreData>
  /** Goes up by one with every change and every reload. */
  rev(): number
  /**
   * Runs `mutator` on a copy of the data and keeps the copy, unless it throws. Records it added or
   * changed get `rev + 1`; when nothing changed, nothing is saved or announced.
   */
  apply<R>(mutator: (draft: StoreData) => R): R
  subscribe(listener: (change: StoreChange) => void): () => void
  /** Waits until every change so far is on disk. */
  flush(): Promise<void>
  /** Stops watching the file and saves what is pending. */
  close(): Promise<void>
}

/** A first-start store: no records and no sample data (R-DATA-8); settings at their defaults. */
export function emptyStore(): StoreData {
  return {
    schemaVersion: 5,
    projects: [],
    tasks: [],
    sessions: [],
    notebooks: [],
    deletedFolders: [],
    pendingDeletes: [],
    settings: { openIn: 'desktop', terminal: 'wt', assistantModel: 'opus', theme: 'system' },
    meta: {},
  }
}

type Rec = Project | Task | ClaudeSession

const sameRecord = (a: Rec, b: Rec) => JSON.stringify({ ...a, rev: 0 }) === JSON.stringify({ ...b, rev: 0 })

/**
 * Bumps the rev of each record in `next` that differs from `prev`; a new one gets rev 1, or the rev it
 * carries when that is higher (a deleted task put back by Undo). Returns those and the ids that went.
 */
function diffRecords<T extends Rec>(prev: readonly T[], next: T[]): { changed: T[]; deleted: string[] } {
  const before = new Map(prev.map((r) => [r.id, r]))
  const changed: T[] = []
  for (const rec of next) {
    const old = before.get(rec.id)
    before.delete(rec.id)
    if (old && sameRecord(old, rec)) continue
    rec.rev = old ? old.rev + 1 : Math.max(1, rec.rev || 0)
    changed.push(rec)
  }
  return { changed, deleted: [...before.keys()] }
}

/** After a reload, every record's rev moves past both the file's and ours, so stale clients get a 409. */
function bumpAll<T extends Rec>(prev: readonly T[], next: T[]) {
  const before = new Map(prev.map((r) => [r.id, r.rev]))
  for (const rec of next) rec.rev = Math.max(Number(rec.rev) || 0, before.get(rec.id) ?? 0) + 1
}

export interface OpenStoreOptions {
  /** A save that failed. The data stays in memory and the next change saves again. */
  onSaveError?: (error: unknown) => void
}

/** Loads the store, or creates and saves an empty one on first start, then watches for hand edits. */
export async function openStore(backend: StoreBackend, { onSaveError = (e) => console.error('Command Center could not save its data:', e) }: OpenStoreOptions = {}): Promise<Store> {
  const loaded = await backend.load()
  let state = loaded ?? emptyStore()
  if (!loaded) await backend.save(state)
  let rev = 0
  const listeners = new Set<(change: StoreChange) => void>()
  const emit = (change: StoreChange) => listeners.forEach((listener) => listener(change))
  const queue = createSaveQueue(() => backend.save(state), onSaveError)

  const unwatch = backend.watch((next) => {
    // The file is now the truth. A save still waiting would only write it back; one already writing
    // will finish with the old data over the edit, so the edit is saved again after it.
    queue.cancel()
    if (queue.saving()) queue.schedule()
    bumpAll(state.projects, next.projects)
    bumpAll(state.tasks, next.tasks)
    bumpAll(state.sessions, next.sessions)
    state = next
    emit({ type: 'reload', rev: ++rev })
  })

  return {
    get: () => state,
    rev: () => rev,
    apply(mutator) {
      const draft = structuredClone(state)
      const result = mutator(draft)
      const projects = diffRecords(state.projects, draft.projects)
      const tasks = diffRecords(state.tasks, draft.tasks)
      const sessions = diffRecords(state.sessions, draft.sessions)
      const fields: Partial<Record<keyof StoreData, unknown>> = {}
      for (const key of Object.keys({ ...state, ...draft }) as (keyof StoreData)[]) {
        if (key !== 'projects' && key !== 'tasks' && key !== 'sessions' && JSON.stringify(state[key]) !== JSON.stringify(draft[key])) fields[key] = draft[key]
      }
      const touched = projects.changed.length + projects.deleted.length + tasks.changed.length + tasks.deleted.length + sessions.changed.length + sessions.deleted.length + Object.keys(fields).length
      if (!touched) return result
      state = draft
      queue.schedule()
      emit({
        type: 'changes',
        rev: ++rev,
        projects: projects.changed,
        tasks: tasks.changed,
        sessions: sessions.changed,
        deleted: { projects: projects.deleted, tasks: tasks.deleted, sessions: sessions.deleted },
        fields: fields as Partial<Omit<StoreData, 'projects' | 'tasks' | 'sessions'>>,
      })
      return result
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    flush: () => queue.flush(),
    async close() {
      unwatch()
      await queue.flush()
    },
  }
}
