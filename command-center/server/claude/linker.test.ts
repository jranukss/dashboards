import { describe, expect, it } from 'vitest'
import { task } from '../../tests/store-builders.ts'
import type { Task } from '../../shared/model.ts'
import type { DesktopRecord } from './desktop.ts'
import { linkPendingLaunches, type DesktopTranscript } from './linker.ts'

const FOLDER = 'C:\\fixtures\\playground'
const T0 = 1_792_400_000_000

const launched = (id: string, at: number, session: Partial<NonNullable<Task['session']>> = {}): Task =>
  task({ id, session: { kind: 'desktop', folder: FOLDER, prompt: 'p', startedAt: at, launch: { at }, ...session } })
const record = (n: number, createdAt: number, over: Partial<DesktopRecord> = {}): DesktopRecord => ({
  sessionId: `local_${n}`,
  cliSessionId: `cli-${n}`,
  cwd: FOLDER,
  createdAt,
  ...over,
})
const transcript = (id: string, bornAt: number, cwd = FOLDER): DesktopTranscript => ({ id, cwd, bornAt })

describe('linkPendingLaunches', () => {
  it('AC 1: one launch and a new record in the same folder return both ids', () => {
    const links = linkPendingLaunches([launched('a', T0)], [record(1, T0 + 5000)], [], [])
    expect(links).toEqual([{ taskId: 'a', cliSessionId: 'cli-1', desktopSessionId: 'local_1' }])
  })

  it('AC 2: two launches in one folder link in launch order, each to the first unlinked record after its own time', () => {
    // The tasks and the records are listed in the wrong order on purpose.
    const tasks = [launched('b', T0 + 60_000), launched('a', T0)]
    const records = [record(2, T0 + 70_000), record(1, T0 + 5000)]
    expect(linkPendingLaunches(tasks, records, [], [])).toEqual([
      { taskId: 'a', cliSessionId: 'cli-1', desktopSessionId: 'local_1' },
      { taskId: 'b', cliSessionId: 'cli-2', desktopSessionId: 'local_2' },
    ])
  })

  it('two launches whose records both came after the second launch still go oldest first', () => {
    const tasks = [launched('a', T0), launched('b', T0 + 1000)]
    const links = linkPendingLaunches(tasks, [record(1, T0 + 5000), record(2, T0 + 6000)], [], [])
    expect(links.map((l) => [l.taskId, l.cliSessionId])).toEqual([
      ['a', 'cli-1'],
      ['b', 'cli-2'],
    ])
  })

  it('AC 3: a record created before the launch is not linked', () => {
    expect(linkPendingLaunches([launched('a', T0)], [record(1, T0 - 60_000)], [], [])).toEqual([])
  })

  it('allows 2 s of clock skew, and no more', () => {
    expect(linkPendingLaunches([launched('a', T0)], [record(1, T0 - 2000)], [], [])).toHaveLength(1)
    expect(linkPendingLaunches([launched('a', T0)], [record(1, T0 - 2001)], [], [])).toHaveLength(0)
  })

  it('skips records already linked to a task, by either id', () => {
    const done = task({ id: 'x', session: { kind: 'desktop', folder: FOLDER, prompt: 'p', startedAt: T0, cliSessionId: 'cli-1' } })
    const byDesktopId = task({ id: 'y', session: { kind: 'desktop', folder: FOLDER, prompt: 'p', startedAt: T0, cliSessionId: 'other', desktopSessionId: 'local_2' } })
    const links = linkPendingLaunches([done, byDesktopId, launched('a', T0)], [record(1, T0 + 1000), record(2, T0 + 2000), record(3, T0 + 3000)], [], [])
    expect(links).toEqual([{ taskId: 'a', cliSessionId: 'cli-3', desktopSessionId: 'local_3' }])
  })

  it('only looks at pending desktop launches', () => {
    const linked = launched('linked', T0, { cliSessionId: 'cli-9' })
    const background = task({ id: 'bg', session: { kind: 'background', folder: FOLDER, prompt: 'p', startedAt: T0 } })
    const cancelled = task({ id: 'none' })
    expect(linkPendingLaunches([linked, background, cancelled], [record(1, T0 + 1000)], [], [])).toEqual([])
  })

  it('ignores records in another folder, and compares folders like sameFolder', () => {
    const records = [record(1, T0 + 1000, { cwd: 'C:\\fixtures\\other' }), record(2, T0 + 2000, { cwd: 'c:\\FIXTURES\\playground\\' })]
    expect(linkPendingLaunches([launched('a', T0)], records, [], [])).toEqual([{ taskId: 'a', cliSessionId: 'cli-2', desktopSessionId: 'local_2' }])
  })

  it('ignores a record that has no CLI session id yet', () => {
    expect(linkPendingLaunches([launched('a', T0)], [record(1, T0 + 1000, { cliSessionId: undefined })], [], [])).toEqual([])
  })

  it('falls back to the first desktop transcript in the folder born after the launch', () => {
    const transcripts = [transcript('old', T0 - 60_000), transcript('elsewhere', T0 + 500, 'C:\\fixtures\\other'), transcript('late', T0 + 9000), transcript('first', T0 + 3000)]
    expect(linkPendingLaunches([launched('a', T0)], [], transcripts, [])).toEqual([{ taskId: 'a', cliSessionId: 'first' }])
  })

  it('a record wins over a transcript, and the fallback can supply the desktop id from a later record', () => {
    expect(linkPendingLaunches([launched('a', T0)], [record(1, T0 + 5000)], [transcript('t', T0 + 1000)], [])[0].cliSessionId).toBe('cli-1')
    const links = linkPendingLaunches([launched('a', T0)], [record(7, T0 - 60_000, { cliSessionId: 't' })], [transcript('t', T0 + 1000)], [])
    expect(links).toEqual([{ taskId: 'a', cliSessionId: 't', desktopSessionId: 'local_7' }])
  })

  it('a SessionStart hook in the same folder links at once, with no record yet', () => {
    const hooks = [
      { sessionId: 'elsewhere', cwd: 'C:\\fixtures\\other', at: T0 + 100 },
      { sessionId: 'before', cwd: FOLDER, at: T0 - 60_000 },
      { sessionId: 'h-1', cwd: FOLDER, at: T0 + 1500 },
    ]
    expect(linkPendingLaunches([launched('a', T0)], [], [], hooks)).toEqual([{ taskId: 'a', cliSessionId: 'h-1' }])
  })

  it('one session never links two launches', () => {
    const hooks = [{ sessionId: 'h-1', cwd: FOLDER, at: T0 + 1500 }]
    const links = linkPendingLaunches([launched('a', T0), launched('b', T0 + 10)], [], [], hooks)
    expect(links).toEqual([{ taskId: 'a', cliSessionId: 'h-1' }])
  })

  it('returns nothing when no launch is pending', () => {
    expect(linkPendingLaunches([], [record(1, T0)], [], [])).toEqual([])
  })
})
