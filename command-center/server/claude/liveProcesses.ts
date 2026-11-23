/**
 * How many Claude processes the records say are alive, for the helper's idle exit (T20.01, T20.02). A pid alone is no
 * identity (the system hands a pid to another program once its process ends), so a session's pid counts only while the
 * start time recorded with it is the one the process has now (CR20.01-01).
 */
import type { Store } from '../../shared/model.ts'
import { isAlive, processStartTime, sameStart } from '../host/processes.ts'
import type { HostEnv } from '../host/paths.ts'

export interface LiveCountDeps {
  data: () => Pick<Store, 'tasks' | 'sessions'> | undefined
  host?: HostEnv
  alive?: (pid: number) => boolean
  startTime?: (pid: number, host?: HostEnv) => Promise<number | undefined>
}

/** Task runs and chat sessions record the pid of the `claude` they started (T07.03, T15.02). */
export function createLiveCount({ data, host, alive = isAlive, startTime = processStartTime }: LiveCountDeps): () => Promise<number> {
  // One verdict per session, for the pid and start time its record has now. The start time of a live process does not change, so it is read once.
  const verdicts = new Map<string, { pid: number; startedAt: number; ours: boolean }>()
  return async () => {
    const { tasks, sessions } = data() ?? { tasks: [], sessions: [] }
    const ids = new Set(sessions.map((s) => s.id))
    for (const id of verdicts.keys()) if (!ids.has(id)) verdicts.delete(id)
    const runs = tasks.filter((task) => task.session?.pid !== undefined && alive(task.session.pid)).length
    const chats = await Promise.all(
      sessions.map(async ({ id, pid, pidStartedAt }) => {
        if (pid === undefined || !alive(pid)) {
          verdicts.delete(id)
          return false
        }
        if (pidStartedAt === undefined) return true
        const known = verdicts.get(id)
        if (known && known.pid === pid && known.startedAt === pidStartedAt) return known.ours
        const ours = sameStart(pidStartedAt, await startTime(pid, host))
        verdicts.set(id, { pid, startedAt: pidStartedAt, ours })
        return ours
      }),
    )
    return runs + chats.filter(Boolean).length
  }
}
