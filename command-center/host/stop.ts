/**
 * The helper's stop (ADR-020 Lifetime, T20.03): when it is told to `stop`, every Claude process tree it owns ends and the
 * sessions that were working or waiting say why (`stopped.by: 'helper-stop'`). Idle sessions keep their status and show
 * nothing; their next message resumes them (product/v2/sessions.md rule 17).
 */
import { markStopped } from '../server/claude/sessions/ownerStop.ts'
import type { ChatManager } from '../server/claude/sdk/manager.ts'
import type { Store } from '../server/store/store.ts'
import { isRunning } from '../shared/sessions.ts'

export interface StopDeps {
  store: Store
  chat: Pick<ChatManager, 'stopAll'>
}

/** Records the stop, ends every process (within 5 s) and flushes the store. Resolves with how many sessions were working or waiting. */
export async function stopSessions({ store, chat }: StopDeps): Promise<number> {
  const running = store.get().sessions.filter(isRunning).map((s) => s.id)
  // Before the processes end: closing a waiting session drops its question, and the record keeps it as `stopped.request`.
  if (running.length) markStopped(store, running, 'helper-stop')
  await chat.stopAll()
  await store.flush()
  return running.length
}
