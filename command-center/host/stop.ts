/**
 * The helper's stop (ADR-020 Lifetime, T20.03): when it is told to `stop`, every Claude process tree it owns ends and the
 * sessions that were working or waiting say why (`stopped.by: 'helper-stop'`). Idle sessions keep their status and show
 * nothing; their next message resumes them (product/v2/sessions.md rule 17).
 */
import { markStopped } from '../server/claude/sessions/ownerStop.ts'
import { waitUntilGone } from '../server/host/quitStop.ts'
import type { GoneDeps, QuitReport, Tracked } from '../server/host/quitStop.ts'
import type { ChatManager } from '../server/claude/sdk/manager.ts'
import type { Store } from '../server/store/store.ts'
import { isRunning } from '../shared/sessions.ts'

export interface StopDeps {
  store: Store
  chat: Pick<ChatManager, 'stopAll'>
}

/** Records the stop, ends every process (within 5 s) and flushes the store. Resolves with how many sessions were working or waiting. */
export async function stopSessions({ store, chat, force }: StopDeps & { force?: boolean }): Promise<number> {
  const running = store.get().sessions.filter(isRunning).map((s) => s.id)
  // Before the processes end: closing a waiting session drops its question, and the record keeps it as `stopped.request`.
  if (running.length) markStopped(store, running, 'helper-stop')
  await chat.stopAll({ force })
  await store.flush()
  return running.length
}

export interface QuitStopDeps extends StopDeps {
  gone?: GoneDeps
}

/**
 * The stop of Quit and stop Claude (T20.06): the same stop with `force`: every recorded tree is killed first and no session is given a stdin close or a grace period (no interrupt, like Orca's immediate kill), then a look every
 * 100 ms, for up to 6.5 s, that each `claude` the sessions recorded (pid and start time) is gone. The records are read first: a stop clears them.
 */
export async function stopAndCheck({ store, chat, gone }: QuitStopDeps): Promise<QuitReport> {
  const tracked: Tracked[] = store
    .get()
    .sessions.filter((s) => s.pid !== undefined && s.pidStartedAt !== undefined)
    .map((s) => ({ pid: s.pid!, startedAt: s.pidStartedAt! }))
  await stopSessions({ store, chat, force: true })
  const survivors = await waitUntilGone(tracked, gone)
  return { ok: survivors.length === 0, survivors }
}
