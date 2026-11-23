import { describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { createLiveCount } from './liveProcesses.ts'

const session = (id: string, pid?: number, pidStartedAt?: number) => ({ id, pid, pidStartedAt }) as ClaudeSession
const task = (pid?: number) => ({ id: 't', session: pid === undefined ? undefined : { kind: 'background', pid } }) as unknown as Task

function setup() {
  const data = { tasks: [] as Task[], sessions: [] as ClaudeSession[] }
  const alive = new Set<number>()
  const started = new Map<number, number>()
  const startTime = vi.fn(async (pid: number) => started.get(pid))
  const count = createLiveCount({ data: () => data as Pick<Store, 'tasks' | 'sessions'>, alive: (pid) => alive.has(pid), startTime })
  return { data, alive, started, startTime, count }
}

describe('T20.02 liveProcesses (CR20.01-01, CR20.02-04)', () => {
  it('counts a session pid only while its start time matches, and task runs by their pid being alive', async () => {
    const s = setup()
    s.data.sessions = [session('a', 10, 1000), session('b', 11, 1000), session('c', 12), session('d', 13, 1000)]
    s.data.tasks = [task(20), task(21)]
    for (const pid of [10, 11, 12, 20]) s.alive.add(pid)
    s.started.set(10, 1000)
    s.started.set(11, 1000 + 3_600_000)
    expect(await s.count()).toBe(3) // a, c (no start time recorded: alive is enough) and the task run 20; b is another program, d and 21 are dead
  })

  it('reads each pid once, and again when the record of a session changes its pid', async () => {
    const s = setup()
    s.data.sessions = [session('a', 10, 1000)]
    s.alive.add(10).add(11)
    s.started.set(10, 1000)
    s.started.set(11, 5000)
    expect(await s.count()).toBe(1)
    expect(await s.count()).toBe(1)
    expect(s.startTime).toHaveBeenCalledTimes(1)

    // The session's process ended and a new one started: a different pid, so it is read afresh.
    s.data.sessions = [session('a', 11, 5000)]
    expect(await s.count()).toBe(1)
    expect(s.startTime).toHaveBeenCalledTimes(2)
  })

  it('a reused pid between two checks is not counted once the record changes; removed sessions leave the cache', async () => {
    const s = setup()
    s.data.sessions = [session('a', 10, 1000)]
    s.alive.add(10)
    s.started.set(10, 1000)
    expect(await s.count()).toBe(1)

    // The session is gone from the store, and its pid is handed to another program that starts later.
    s.data.sessions = []
    expect(await s.count()).toBe(0)
    s.started.set(10, 9_000_000)
    // A new record that names that pid with its own recorded start time is judged on its own, not on the old verdict.
    s.data.sessions = [session('a', 10, 1000)]
    expect(await s.count()).toBe(0)
    expect(s.startTime).toHaveBeenCalledTimes(2)
  })

  it('forgets a pid whose process is gone, so a later program with that pid is read again', async () => {
    const s = setup()
    s.data.sessions = [session('a', 10, 1000)]
    s.alive.add(10)
    s.started.set(10, 1000)
    expect(await s.count()).toBe(1)
    s.alive.delete(10)
    expect(await s.count()).toBe(0)
    s.alive.add(10)
    s.started.set(10, 9_000_000)
    expect(await s.count()).toBe(0)
  })
})
