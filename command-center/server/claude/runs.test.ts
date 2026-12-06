import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../host/paths.ts'
import { isAlive, processStartTime, spawnChild } from '../host/processes.ts'
import type { StoreBackend } from '../store/backend.ts'
import { runCommand } from '../store/commands/index.ts'
import { emptyStore, openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { archiveFacts } from '../../src/features/archive/archiveFacts.ts'
import { createRuns, NOT_RUNNING, projectHooks, STOPPED_TEXT, WONT_END } from './runs.ts'
import type { Runs } from './runs.ts'

// The real lookup spawns PowerShell per pid on Windows, seconds under load: only processes.test.ts runs it.
vi.mock('../host/processes.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../host/processes.ts')>()
  return { ...real, processStartTime: vi.fn(real.processStartTime) }
})

const root = tempFolder('cc-runs-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const NOW = 1_760_000_000_000
const folder = path.join(root, 'Playground')
const home = path.join(root, 'claude-home')
mkdirSync(folder, { recursive: true })
mkdirSync(home, { recursive: true })

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })
const project = (over: Partial<Project> = {}): Project => ({ id: 'p-play', name: 'Playground', color: 'cobalt', folder, createdAt: 1, rev: 1, ...over })
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, projectId: 'p-play', title: id, details: '', status: 'pending', priority: 'none', order: 1024, createdAt: 1, updatedAt: 1, history: [{ at: 1, status: 'pending', text: 'Created' }], rev: 1, ...over })
const running = (id: string, pid: number, over: Partial<Task> = {}): Task =>
  task(id, { status: 'progress', session: { kind: 'background', folder, prompt: id, startedAt: 1, cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits', pid }, ...over })

const opened: Store[] = []
const made: Runs[] = []
const strays: number[] = []
/** When each stray process was spawned: what the fake start-time lookup answers, as the real lookup would for a process just started. */
const spawnedAt = new Map<number, number>()
const fakeStartTime = async (pid: number) => spawnedAt.get(pid)
afterEach(async () => {
  made.splice(0).forEach((r) => r.close())
  for (const pid of strays.splice(0)) {
    try {
      process.kill(pid)
    } catch {
      // Already gone: the test ended it.
    }
  }
  await Promise.all(opened.splice(0).map((s) => s.close()))
})
async function setup(tasks: Task[], projects: Project[] = [project()], extra: { startTime?: (pid: number) => Promise<number | undefined> } = {}) {
  const store = await openStore(memory({ ...emptyStore(), projects, tasks }))
  opened.push(store)
  const log = vi.fn()
  const runs = createRuns({ store, host: hostEnv({ CC_CLAUDE_BIN: STUB_CLAUDE }), now: () => NOW, pollMs: 50, log, startTime: extra.startTime ?? fakeStartTime })
  made.push(runs)
  const get = (id: string) => store.get().tasks.find((t) => t.id === id)!
  return { store, runs, get, log }
}

async function until(check: () => boolean, ms = 8000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting')
    await new Promise((r) => setTimeout(r, 25))
  }
}

/** A process that outlives the test's Runs, as the run of a server that restarted. */
function stray(): number {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
  child.unref()
  strays.push(child.pid!)
  spawnedAt.set(child.pid!, Date.now())
  return child.pid!
}

/** The stub `claude` running a scenario the way a v1 run did before the server restarted; `childPidFile` gets the pid of the tool process it starts. */
function v1Run(scenario: string, childPidFile?: string): number {
  const child = spawnChild(STUB_CLAUDE, ['-p', '--output-format', 'json'], { cwd: folder, stdin: `x #scenario:${scenario}`, env: { ...process.env, CC_CLAUDE_HOME: home, ...(childPidFile && { CC_STUB_CHILD_PID_FILE: childPidFile }) } })
  child.stdout?.resume()
  child.stderr?.resume()
  strays.push(child.pid!)
  spawnedAt.set(child.pid!, Date.now())
  return child.pid!
}

/** A run record whose process started just now, as one the previous server started would have. */
const recorded = (id: string, pid: number) => running(id, pid, { session: { kind: 'background', folder, prompt: id, startedAt: Date.now(), cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits', pid } })

describe('stop', () => {
  it('AC 4: ends the process, moves the task to the top of Waiting with "Stopped by you", and a second Stop is refused', async () => {
    const pid = v1Run('slow')
    const { runs, get } = await setup([recorded('t-a', pid), task('t-w', { status: 'waiting', order: 500 })])
    await runs.adopt()
    expect(isAlive(pid)).toBe(true)
    expect(await runs.stop('t-a')).toEqual({ ok: true })
    expect(isAlive(pid)).toBe(false)
    const stopped = get('t-a')
    expect(stopped).toMatchObject({ status: 'waiting', order: 500 - 1024, history: expect.arrayContaining([{ at: NOW, status: 'waiting', text: STOPPED_TEXT.you }]) })
    expect(stopped.session).toMatchObject({ stopped: { by: 'you', at: NOW }, cliSessionId: 'sid-t-a' })
    expect(stopped.session!.pid).toBeUndefined()
    expect(await runs.stop('t-a')).toMatchObject({ ok: false, status: 409, error: NOT_RUNNING })
  })

  it('CR07.05-02: two Stops at once end the run once; the second is refused', async () => {
    const { runs } = await setup([recorded('t-a', v1Run('slow'))])
    await runs.adopt()
    const results = await Promise.all([runs.stop('t-a'), runs.stop('t-a', { by: 'archive' })])
    expect(results.map((r) => r.ok).sort()).toEqual([false, true])
    expect(results.find((r) => !r.ok)).toMatchObject({ status: 409, error: NOT_RUNNING })
  })

  it('CR07.05-04: Stop ends a child process of the run too (AC 4)', async () => {
    const childPidFile = path.join(root, 'child-stop.pid')
    rmSync(childPidFile, { force: true })
    const { runs } = await setup([recorded('t-a', v1Run('slow', childPidFile))])
    await runs.adopt()
    await until(() => existsSync(childPidFile) && readFileSync(childPidFile, 'utf8') !== '')
    const child = Number(readFileSync(childPidFile, 'utf8'))
    expect(isAlive(child)).toBe(true)
    await runs.stop('t-a')
    await until(() => !isAlive(child))
  })

  it('refuses a task with no run, a desktop conversation, an unknown task and a run that already finished (negative)', async () => {
    const { runs } = await setup([task('t-none'), task('t-desktop', { session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'x' } }), running('t-done', 0)])
    expect(await runs.stop('t-none')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.stop('t-desktop')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.stop('nope')).toMatchObject({ ok: false, status: 404 })
  })
})

describe('adopt', () => {
  it("setup's default start-time lookup is the fake; the real processStartTime is never called", async () => {
    const pid = stray()
    const { runs } = await setup([recorded('t-a', pid)])
    await runs.adopt()
    await runs.stop('t-a')
    expect(vi.mocked(processStartTime)).not.toHaveBeenCalled()
    expect(await fakeStartTime(pid)).toBe(spawnedAt.get(pid))
    expect(await fakeStartTime(2 ** 22 - 3)).toBeUndefined()
  })

  it('AC 5: re-adopts a pid that is alive after a restart and is the recorded run, and Stop still ends it', async () => {
    const pid = stray()
    const { runs, get } = await setup([recorded('t-a', pid)])
    await runs.adopt()
    expect(get('t-a').session!.pid).toBe(pid)
    expect(await runs.stop('t-a')).toEqual({ ok: true })
    expect(isAlive(pid)).toBe(false)
    expect(get('t-a')).toMatchObject({ status: 'waiting', session: { stopped: { by: 'you' } } })
  })

  /** A resumed run: the session began long ago, and the process now recorded started at `runStartedAt`. */
  const resumed = (id: string, pid: number, runStartedAt: number) =>
    running(id, pid, { session: { kind: 'background', folder, prompt: id, startedAt: 1, runStartedAt, cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits', pid } })

  it('CR07.06-01: a resumed run with an old startedAt and a fresh runStartedAt is adopted and stoppable', async () => {
    const pid = stray()
    const { runs, get } = await setup([resumed('t-r', pid, Date.now())])
    await runs.adopt()
    expect(get('t-r').session!.pid).toBe(pid)
    expect(await runs.stop('t-r')).toEqual({ ok: true })
    expect(isAlive(pid)).toBe(false)
    expect(get('t-r').session!.runStartedAt).toBeUndefined()
  })

  it('CR07.06-01: a resumed run whose runStartedAt is stale is not adopted and never killed (negative)', async () => {
    const pid = stray()
    const { runs, get } = await setup([resumed('t-s', pid, 1)])
    await runs.adopt()
    expect(get('t-s').session!.pid).toBeUndefined()
    expect(get('t-s').session!.runStartedAt).toBeUndefined()
    expect(await runs.stop('t-s')).toMatchObject({ ok: false, status: 409, error: NOT_RUNNING })
    expect(isAlive(pid)).toBe(true)
  })

  it('CR07.05-01: a live process that is not the recorded run is not adopted and never killed (negative)', async () => {
    const other = stray()
    // Recorded long before this process started: the number was reused.
    const { runs, get } = await setup([running('t-reused', other)])
    await runs.adopt()
    expect(get('t-reused').session!.pid).toBeUndefined()
    expect(get('t-reused').status).toBe('progress')
    expect(await runs.stop('t-reused')).toMatchObject({ ok: false, status: 409, error: NOT_RUNNING })
    expect(isAlive(other)).toBe(true)
  })

  it('CR07.05-01: a process that started after the run was recorded is not adopted (negative)', async () => {
    const other = stray()
    const { runs, get } = await setup([recorded('t-later', other)], [project()], { startTime: async () => Date.now() + 60_000 })
    await runs.adopt()
    expect(get('t-later').session!.pid).toBeUndefined()
    expect(isAlive(other)).toBe(true)
  })

  it('CR07.05-01: a start time that cannot be read means not adopted, and not killed (negative)', async () => {
    const other = stray()
    const { runs, get } = await setup([recorded('t-blind', other)], [project()], { startTime: async () => undefined })
    await runs.adopt()
    expect(get('t-blind').session!.pid).toBeUndefined()
    expect(isAlive(other)).toBe(true)
  })

  it('CR07.05-01: Stop on a recorded pid that was never adopted checks it too, and refuses a process that is not the run (negative)', async () => {
    const other = stray()
    const { runs, get } = await setup([running('t-never', other)])
    expect(await runs.stop('t-never')).toMatchObject({ ok: false, status: 409, error: NOT_RUNNING })
    expect(isAlive(other)).toBe(true)
    expect(get('t-never').session!.pid).toBeUndefined()
    expect(get('t-never').status).toBe('progress')
  })

  it('forgets a pid that is gone, at once, and one that dies later, within a poll', async () => {
    const pid = stray()
    const { runs, get } = await setup([running('t-dead', 2 ** 22 - 3), recorded('t-later', pid)])
    await runs.adopt()
    expect(get('t-dead').session!.pid).toBeUndefined()
    expect(get('t-later').session!.pid).toBe(pid)
    process.kill(pid)
    await until(() => get('t-later').session!.pid === undefined)
    expect(get('t-later').session!.stopped).toBeUndefined()
  })

  it('T07.09 dead stored pids are cleared at start and never counted or stopped (AC 11)', async () => {
    const pid = stray()
    const { runs, store, get, log } = await setup([running('t-dead-1', 2 ** 22 - 3), running('t-dead-2', 2 ** 22 - 4), running('t-dead-3', 2 ** 22 - 5), recorded('t-live', pid)])
    await runs.adopt()
    for (const id of ['t-dead-1', 't-dead-2', 't-dead-3']) {
      expect(get(id).session!.pid).toBeUndefined()
      expect(log).toHaveBeenCalledWith(expect.stringContaining(id))
    }
    expect(get('t-live').session!.pid).toBe(pid)
    // The list the dialogs count and the hooks stop: the one live run.
    expect(archiveFacts(store.get().tasks, new Date()).sessions).toBe(1)
    const stop = vi.fn(runs.stop)
    const outcome = runCommand(store, { type: 'project.archive', payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, projectHooks(store, stop, log))
    expect(outcome.status === 200 && (await outcome.stops)).toEqual([])
    expect(stop.mock.calls).toEqual([['t-live', { by: 'archive' }]])
    expect(isAlive(pid)).toBe(false)
  })

  it('T07.09 a pid recorded in a pending project delete is checked too', async () => {
    const { runs, store } = await setup([])
    store.apply((draft) => {
      draft.pendingDeletes.push({ id: 'pd-1', kind: 'project', recordId: 'p-play', at: 1, tasks: [running('t-pending', 2 ** 22 - 3)] })
    })
    await runs.adopt()
    expect(store.get().pendingDeletes[0].tasks![0].session!.pid).toBeUndefined()
  })

  it('leaves a stopped run and a desktop conversation alone', async () => {
    const pid = stray()
    const stopped = recorded('t-stopped', pid)
    stopped.session!.stopped = { by: 'you', at: 2 }
    const { runs, get } = await setup([stopped, task('t-desktop', { session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1 } })])
    await runs.adopt()
    expect(get('t-stopped').session!.pid).toBe(pid)
    expect(await runs.stop('t-stopped')).toMatchObject({ ok: false, status: 409 })
    expect(isAlive(pid)).toBe(true)
  })
})

describe('archiving and deleting stop runs (AC 8)', () => {
  const tasks = () => [running('t-a', 111), running('t-b', 222), task('t-desktop', { status: 'progress', session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'c' } }), task('t-idle'), running('t-ended', 0, { session: { kind: 'background', folder, prompt: 'p', startedAt: 1, cliSessionId: 'e' } }), running('t-other', 333, { projectId: 'p-other' })]
  const projects = [project(), project({ id: 'p-other', name: 'Other' })]

  async function commands(stop: Runs['stop']) {
    const store = await openStore(memory({ ...emptyStore(), projects, tasks: tasks() }))
    opened.push(store)
    const log = vi.fn()
    return { store, log, hooks: projectHooks(store, stop, log) }
  }

  it('project.archive calls stop once for each live background run of the project, never for desktop sessions', async () => {
    const stop = vi.fn(async () => ({ ok: true as const }))
    const { store, hooks } = await commands(stop)
    const outcome = runCommand(store, { type: 'project.archive', payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    expect(outcome.status).toBe(200)
    expect(stop.mock.calls).toEqual([
      ['t-a', { by: 'archive' }],
      ['t-b', { by: 'archive' }],
    ])
  })

  it('project.delete does the same with the tasks the delete took out of the board', async () => {
    const stop = vi.fn(async () => ({ ok: true as const }))
    const { store, hooks } = await commands(stop)
    const outcome = runCommand(store, { type: 'project.delete', payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    expect(outcome.status).toBe(200)
    expect(store.get().tasks.some((t) => t.id === 't-a')).toBe(false)
    expect(stop.mock.calls).toEqual([
      ['t-a', { by: 'delete' }],
      ['t-b', { by: 'delete' }],
    ])
  })

  it.each(['project.archive', 'project.delete'])('%s still commits when stop throws, rejects or fails, and logs it (negative)', async (type) => {
    const stop = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('boom')
      })
      .mockRejectedValueOnce(new Error('nope'))
    const { store, hooks, log } = await commands(stop)
    const outcome = runCommand(store, { type, payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    expect(outcome.status).toBe(200)
    expect(store.get().projects.some((p) => p.id === 'p-play' && p.closedAt !== undefined) || !store.get().projects.some((p) => p.id === 'p-play')).toBe(true)
    await until(() => log.mock.calls.length === 2)
    expect(log.mock.calls.map(([m]) => m)).toEqual([expect.stringContaining('t-a: boom'), expect.stringContaining('t-b: nope')])
  })

  it.each(['project.archive', 'project.delete'])('T07.09 %s answers with the reason of each run that would not stop, and not for one that had just finished (AC 5, 7)', async (type) => {
    const stop = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, error: WONT_END })
      .mockResolvedValueOnce({ ok: false, status: 409, error: NOT_RUNNING })
    const { store, hooks, log } = await commands(stop)
    const outcome = runCommand(store, { type, payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    expect(outcome.status).toBe(200)
    expect(outcome.status === 200 && (await outcome.stops)).toEqual(["the process wouldn't end"])
    expect(log).toHaveBeenCalledTimes(1)
  })

  it('kills the real process, and its child, of a project that is deleted, and the pending delete keeps the task as stopped (CR07.05-04)', async () => {
    const childPidFile = path.join(root, 'child-delete.pid')
    rmSync(childPidFile, { force: true })
    const pid = v1Run('slow', childPidFile)
    const { store, runs } = await setup([recorded('t-a', pid)])
    await runs.adopt()
    await until(() => existsSync(childPidFile) && readFileSync(childPidFile, 'utf8') !== '')
    const child = Number(readFileSync(childPidFile, 'utf8'))
    const hooks = projectHooks(store, runs.stop, () => undefined)
    runCommand(store, { type: 'project.delete', payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    await until(() => !isAlive(pid))
    await until(() => !isAlive(child))
    await until(() => store.get().pendingDeletes[0]!.tasks![0]!.session!.stopped !== undefined)
    expect(store.get().pendingDeletes[0]!.tasks![0]).toMatchObject({ status: 'waiting', session: { stopped: { by: 'delete' } } })
  })
})

describe('T18.01 an ended v1 run becomes an app session', () => {
  /** A v1 conversation whose process is gone. */
  const ended = (id: string, over: Partial<Task> = {}) => task(id, { status: 'progress', session: { kind: 'background', folder, prompt: id, startedAt: 1, cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits' }, ...over })

  it('AC 3: a live v1 run is followed until it ends, then becomes resumable in chat', async () => {
    const pid = stray()
    const { runs, get, store } = await setup([recorded('t-a', pid)])
    await runs.adopt()
    expect(await runs.resume('t-a')).toMatchObject({ ok: false, status: 409, error: 'Claude is still working on this task.' })
    process.kill(pid)
    await until(() => get('t-a').session!.pid === undefined)
    // The follower still reads how it ended: the session stays a background one until Juan continues it.
    expect(get('t-a').session!.kind).toBe('background')
    expect(await runs.resume('t-a')).toEqual({ ok: true, sessionId: 's-t-a' })
    expect(get('t-a').session).toMatchObject({ kind: 'app', appSessionId: 's-t-a', cliSessionId: 'sid-t-a', folder })
    expect(get('t-a').session).not.toHaveProperty('pid')
    expect(store.get().sessions).toEqual([expect.objectContaining({ id: 's-t-a', claudeSessionId: 'sid-t-a', owner: { kind: 'task', taskId: 't-a' }, cwd: folder, view: 'chat', state: 'idle', permissionMode: 'acceptEdits' })])
  })

  it('keeps the question and the stop on the task, and the record of a waiting task waits', async () => {
    const asked = task('t-q', { status: 'waiting', session: { kind: 'background', folder, prompt: 'p', startedAt: 1, cliSessionId: 'sid-q', question: 'Which one?', askedAt: 5, stopped: { by: 'you', at: 6 } } })
    const { runs, get, store } = await setup([asked])
    expect(await runs.resume('t-q')).toEqual({ ok: true, sessionId: 's-t-q' })
    expect(get('t-q').session).toMatchObject({ kind: 'app', question: 'Which one?', askedAt: 5, stopped: { by: 'you', at: 6 } })
    expect(store.get().sessions[0]).toMatchObject({ state: 'waiting', question: 'Which one?' })
  })

  it('answers the same session again, and makes no second record', async () => {
    const { runs, store } = await setup([ended('t-a')])
    const first = await runs.resume('t-a')
    expect(await runs.resume('t-a')).toEqual(first)
    expect(store.get().sessions).toHaveLength(1)
  })

  it('refuses an unknown task, a task with no v1 conversation, and an archived project (negative)', async () => {
    const { runs, store } = await setup([task('t-none'), task('t-desktop', { session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'x' } }), ended('t-old', { projectId: 'p-closed' })], [project(), project({ id: 'p-closed', name: 'Old', closedAt: 5 })])
    expect(await runs.resume('nope')).toMatchObject({ ok: false, status: 404 })
    expect(await runs.resume('t-none')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.resume('t-desktop')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.resume('t-old')).toMatchObject({ ok: false, status: 409, error: 'Old is archived. Unarchive it to continue Claude.' })
    expect(store.get().sessions).toEqual([])
  })
})
