/**
 * The sweep at helper start (ADR-020 Orphans, T20.02): what a helper that died left behind is cleaned up before the
 * new one answers anybody. A `claude` the dead helper started is stopped when its pid still has the start time that
 * was recorded (a pid alone is not an identity), and every session recorded as working or waiting is marked stopped:
 * a fresh helper runs none of them, whatever became of their processes. Idle sessions keep their status and show
 * nothing; their next message resumes them (product/v2/sessions.md rule 17).
 */
import { createOwned } from '../server/claude/owned.ts'
import type { OwnedDeps } from '../server/claude/owned.ts'
import { markStopped } from '../server/claude/sessions/ownerStop.ts'
import { isRunning } from '../shared/sessions.ts'

export interface SweepResult {
  /** Process trees that were stopped. */
  killed: number
  /** Sessions marked stopped. */
  stopped: number
}

export async function sweepAtStart(deps: OwnedDeps): Promise<SweepResult> {
  const killed = await createOwned(deps).sweepOrphans()
  const stale = deps.store.get().sessions.filter(isRunning).map((s) => s.id)
  if (stale.length) markStopped(deps.store, stale, 'helper-restart')
  return { killed, stopped: stale.length }
}
