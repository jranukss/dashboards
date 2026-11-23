/**
 * The `claude` process trees the app owns (ADR-014, ADR-020): which pid belongs to which session, recorded on the
 * session (`pid`, `pidStartedAt`) so that a helper that died can be cleaned up after at the next start.
 * A pid alone is not an identity (the system reuses them); the start time is.
 */
import type { Store } from '../store/store.ts'
import { hostEnv } from '../host/paths.ts'
import { isAlive, processStartTime, sameStart } from '../host/processes.ts'
import type { HostEnv } from '../host/paths.ts'
import { killProcessTree } from './sdk/spawn.ts'

/** `stopAll` gives up on a tree after this long. */
const STOP_ALL_MS = 5000

export interface OwnedDeps {
  store: Store
  host?: HostEnv
  killTree?: (pid: number, host: HostEnv) => Promise<boolean>
  startTime?: (pid: number, host: HostEnv) => Promise<number | undefined>
  alive?: (pid: number) => boolean
  log?: (message: string) => void
}

export interface Owned {
  /** Records `pid` as started for session `sessionId`, with its start time. */
  register(sessionId: string, pid: number): Promise<void>
  /** Forgets the session's process (it exited) and clears the record. */
  release(sessionId: string): void
  /** Stops every owned tree, within 5 s, and clears the pids. */
  stopAll(reason: string): Promise<void>
  /** At helper start: stops trees a dead helper left (same pid, same start time) and clears every stale pid. */
  sweepOrphans(): Promise<number>
}

export function createOwned({ store, host = hostEnv(), killTree = killProcessTree, startTime = processStartTime, alive = isAlive, log = () => {} }: OwnedDeps): Owned {
  const owned = new Map<string, number>()

  function setPid(sessionId: string, pid: number | undefined, startedAt?: number) {
    store.apply((draft) => {
      const session = draft.sessions.find((s) => s.id === sessionId)
      if (!session) return
      if (pid === undefined) {
        delete session.pid
        delete session.pidStartedAt
      } else {
        session.pid = pid
        if (startedAt !== undefined) session.pidStartedAt = startedAt
        else delete session.pidStartedAt
      }
    })
  }

  return {
    async register(sessionId, pid) {
      owned.set(sessionId, pid)
      setPid(sessionId, pid, await startTime(pid, host))
      // The record is how a later helper finds this process if this one dies: it must be on disk before anything else happens.
      await store.flush()
    },
    release(sessionId) {
      owned.delete(sessionId)
      setPid(sessionId, undefined)
    },
    async stopAll(reason) {
      const entries = [...owned.entries()]
      owned.clear()
      log(`Stopping ${entries.length} Claude process tree(s): ${reason}`)
      await Promise.all(
        entries.map(async ([sessionId, pid]) => {
          let timer: NodeJS.Timeout
          const limit = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), STOP_ALL_MS)))
          await Promise.race([killTree(pid, host).catch(() => false), limit]).finally(() => clearTimeout(timer))
          setPid(sessionId, undefined)
        }),
      )
    },
    async sweepOrphans() {
      let stopped = 0
      const recorded = store.get().sessions.filter((s) => s.pid !== undefined && !owned.has(s.id))
      // Side by side: reading a start time takes a moment, and the app waits for the sweep to be done.
      await Promise.all(
        recorded.map(async (session) => {
          const pid = session.pid!
          if (alive(pid) && session.pidStartedAt !== undefined && sameStart(session.pidStartedAt, await startTime(pid, host))) {
            await killTree(pid, host).catch(() => false)
            stopped++
            log(`Stopped a Claude process left by an earlier run (session ${session.id})`)
          }
          setPid(session.id, undefined)
        }),
      )
      return stopped
    },
  }
}
