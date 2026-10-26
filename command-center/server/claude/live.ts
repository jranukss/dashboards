/**
 * The LiveMap: live details of every followed session, by task id (architecture §3, ADR-005). It is
 * memory only. A change is sent to the open tabs once; an unchanged entry sends nothing.
 */
import type { LiveEntry, LiveMessage } from '../../shared/live.ts'

export interface LiveMap {
  /** Sets, changes or (with undefined) removes a task's entry, and publishes when that changes it. */
  set(taskId: string, entry: LiveEntry | undefined): void
  get(taskId: string): LiveEntry | undefined
  /** Every entry, for a tab that connects between changes. */
  all(): Record<string, LiveEntry>
  /** The ids that have an entry. */
  ids(): string[]
}

export function createLiveMap(publish: (message: LiveMessage) => void): LiveMap {
  const entries = new Map<string, LiveEntry>()
  return {
    set(taskId, entry) {
      const before = entries.get(taskId)
      if (!entry) {
        if (entries.delete(taskId)) publish({ taskId, state: 'none' })
        return
      }
      if (before && JSON.stringify(before) === JSON.stringify(entry)) return
      entries.set(taskId, entry)
      publish({ taskId, ...entry })
    },
    get: (taskId) => entries.get(taskId),
    all: () => Object.fromEntries(entries),
    ids: () => [...entries.keys()],
  }
}
