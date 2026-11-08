import { describe, expect, it } from 'vitest'
import { task } from '../../tests/store-builders.ts'
import type { Task } from '../../shared/model.ts'
import type { DesktopRecord } from './desktop.ts'
import { linkPendingLaunches, promptsMatch, type DesktopTranscript } from './linker.ts'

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

  describe('by hook (T12.04)', () => {
    // A record with no cwd of its own: the hook's cwd is what places the session in the launch's folder.
    const bare = (n: number, createdAt = T0 + 1500) => record(n, createdAt, { cwd: undefined })

    it('T12.04 hook start links only through a record with the same cliSessionId', () => {
      const hooks = [
        { sessionId: 'elsewhere', cwd: 'C:\\fixtures\\other', at: T0 + 100 },
        { sessionId: 'before', cwd: FOLDER, at: T0 - 60_000 },
        { sessionId: 'cli-1', cwd: FOLDER, at: T0 + 1500 },
      ]
      expect(linkPendingLaunches([launched('a', T0)], [bare(1)], [], hooks)).toEqual([{ taskId: 'a', cliSessionId: 'cli-1', desktopSessionId: 'local_1' }])
    })

    it('T12.04 a hook cwd in upper case with forward slashes matches the folder', () => {
      const hooks = [{ sessionId: 'cli-1', cwd: 'C:/FIXTURES/PLAYGROUND/', at: T0 + 1500 }]
      expect(linkPendingLaunches([launched('a', T0)], [bare(1)], [], hooks).map((l) => l.taskId)).toEqual(['a'])
    })

    it('T12.04 a hook start with no record never links, even in the same folder (a terminal session)', () => {
      const hooks = [{ sessionId: 'terminal', cwd: FOLDER, at: T0 + 1500 }]
      expect(linkPendingLaunches([launched('a', T0)], [record(9, T0 + 1500, { cliSessionId: 'cli-other', cwd: 'C:\\fixtures\\other' })], [], hooks)).toEqual([])
      expect(linkPendingLaunches([launched('a', T0)], [], [], hooks)).toEqual([])
    })

    it('one session never links two launches', () => {
      const hooks = [{ sessionId: 'cli-1', cwd: FOLDER, at: T0 + 1500 }]
      const links = linkPendingLaunches([launched('a', T0), launched('b', T0 + 10)], [bare(1)], [], hooks)
      expect(links).toEqual([{ taskId: 'a', cliSessionId: 'cli-1', desktopSessionId: 'local_1' }])
    })
  })

  it('returns nothing when no launch is pending', () => {
    expect(linkPendingLaunches([], [record(1, T0)], [], [])).toEqual([])
  })

  describe('by prompt (CR07.02-03)', () => {
    const asking = (id: string, at: number, prompt: string) => launched(id, at, { prompt })

    it("AC 7: the record whose first message is B's prompt links to B, and A stays pending", () => {
      const tasks = [asking('a', T0, 'Fix the calendar'), asking('b', T0 + 1000, 'Write the release notes')]
      const links = linkPendingLaunches(tasks, [record(1, T0 + 5000)], [], [], new Map([['cli-1', 'Write the release notes']]))
      expect(links).toEqual([{ taskId: 'b', cliSessionId: 'cli-1', desktopSessionId: 'local_1' }])
    })

    it('AC 8: when no prompt matches, the oldest launch gets the session', () => {
      const tasks = [asking('b', T0 + 1000, 'Write the release notes'), asking('a', T0, 'Fix the calendar')]
      const links = linkPendingLaunches(tasks, [record(1, T0 + 5000)], [], [], new Map([['cli-1', 'Something else entirely']]))
      expect(links.map((l) => l.taskId)).toEqual(['a'])
    })

    it('falls back to launch order when the first message is not known', () => {
      const tasks = [asking('a', T0, 'x'), asking('b', T0 + 1000, 'y')]
      expect(linkPendingLaunches(tasks, [record(1, T0 + 5000)], [], []).map((l) => l.taskId)).toEqual(['a'])
    })

    it('a prompt match wins over launch order whichever session comes first', () => {
      const tasks = [asking('a', T0, 'Fix the calendar'), asking('b', T0 + 1000, 'Write the release notes')]
      const firstMessages = new Map([
        ['cli-1', 'something else'],
        ['cli-2', 'Fix the calendar'],
      ])
      const links = linkPendingLaunches(tasks, [record(1, T0 + 5000), record(2, T0 + 6000)], [], [], firstMessages)
      expect(links.map((l) => [l.taskId, l.cliSessionId])).toEqual([
        ['a', 'cli-2'],
        ['b', 'cli-1'],
      ])
    })

    it('matches transcripts and hooks the same way', () => {
      const tasks = [asking('a', T0, 'one'), asking('b', T0 + 1000, 'two')]
      expect(linkPendingLaunches(tasks, [], [transcript('t-1', T0 + 4000)], [], new Map([['t-1', 'two']])).map((l) => l.taskId)).toEqual(['b'])
      const hooks = [{ sessionId: 'cli-1', cwd: FOLDER, at: T0 + 4000 }]
      expect(linkPendingLaunches(tasks, [record(1, T0 + 4000, { cwd: undefined })], [], hooks, new Map([['cli-1', 'two']])).map((l) => l.taskId)).toEqual(['b'])
    })

    it('a match still needs the launch time and the folder', () => {
      const late = [asking('a', T0, 'one'), asking('b', T0 + 60_000, 'two')]
      expect(linkPendingLaunches(late, [record(1, T0 + 5000)], [], [], new Map([['cli-1', 'two']])).map((l) => l.taskId)).toEqual(['a'])
      const elsewhere = task({ id: 'c', session: { kind: 'desktop', folder: 'C:\\fixtures\\other', prompt: 'two', startedAt: T0, launch: { at: T0 } } })
      expect(linkPendingLaunches([asking('a', T0, 'one'), elsewhere], [record(1, T0 + 5000)], [], [], new Map([['cli-1', 'two']])).map((l) => l.taskId)).toEqual(['a'])
    })
  })

  describe('promptsMatch', () => {
    it('trims, and accepts an exact or prefix match either way', () => {
      expect(promptsMatch('  Fix it  ', 'Fix it')).toBe(true)
      expect(promptsMatch('Fix the calendar refresh\n\nDetails here', 'Fix the calendar refresh')).toBe(true)
      expect(promptsMatch('Fix', 'Fix the calendar refresh')).toBe(true)
      expect(promptsMatch('Fix the calendar', 'Write notes')).toBe(false)
      expect(promptsMatch('', 'Write notes')).toBe(false)
      expect(promptsMatch('Write notes', '   ')).toBe(false)
    })
  })
})
