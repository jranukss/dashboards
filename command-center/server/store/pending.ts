/**
 * Finalizing pending deletes (Q-047, architecture §4.1): the Undo toast is over, so the delete is final
 * and a deleted project's folder is never imported again (R-PROJ-3).
 */
import { runCommand } from './commands/index.ts'
import type { Store } from './store.ts'

/**
 * Finalizes every pending delete, or only those a connection made when `connId` is given. On start it
 * clears what a process that died left behind; on a closed stream it clears what that tab made.
 */
export function finalizeAllPending(store: Store, connId?: string): void {
  for (const pending of store.get().pendingDeletes.filter((d) => connId === undefined || d.connId === connId)) {
    runCommand(store, { type: 'pendingDelete.finalize', payload: { id: pending.id } })
  }
}
