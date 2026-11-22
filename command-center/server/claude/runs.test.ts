import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../host/paths.ts'
import { isAlive, processStartTime } from '../host/processes.ts'
import type { StoreBackend } from '../store/backend.ts'
import { runCommand } from '../store/commands/index.ts'
import { emptyStore, openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { archiveFacts } from '../../src/features/archive/archiveFacts.ts'
import { createRuns, NO_CLI, NOT_RUNNING, projectHooks, REPLY_GRACE_MS, RUN_SYSTEM_PROMPT, WONT_END } from './runs.ts'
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
const argsLog = path.join(root, 'args.log')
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
beforeEach(() => writeFileSync(argsLog, ''))

async function setup(tasks: Task[], projects: Project[] = [project()], env: Record<string, string> = {}, extra: { startTime?: (pid: number) => Promise<number | undefined>; childPidFile?: string; replyGraceMs?: number } = {}) {
  const store = await openStore(memory({ ...emptyStore(), projects, tasks }))
  opened.push(store)
  const log = vi.fn()
  const host = hostEnv({ CC_CLAUDE_BIN: STUB_CLAUDE, ...env })
  const runs = createRuns({ store, host, env: { ...process.env, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: argsLog, ...(extra.childPidFile && { CC_STUB_CHILD_PID_FILE: extra.childPidFile }) }, now: () => NOW, pollMs: 50, log, replyGraceMs: extra.replyGraceMs, startTime: extra.startTime ?? fakeStartTime })
  made.push(runs)
  const get = (id: string) => store.get().tasks.find((t) => t.id === id)!
  const calls = () =>
    readFileSync(argsLog, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { args: string[]; cwd: string })
  return { store, runs, get, calls, log, host }
}

async function until(check: () => boolean, ms = 8000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting')
    await new Promise((r) => setTimeout(r, 25))
  }
}

const flag = (args: string[], name: string) => args[args.indexOf(name) + 1]

describe('start (background)', () => {
  it('AC 2: runs claude -p in the folder with acceptEdits, the NEEDS INPUT rule and a session id, and links the task at once', async () => {
    const { runs, get, calls } = await setup([task('t-a', { title: 'Fix it', details: 'Now' })])
    expect(await runs.start('t-a', 'Fix it\n\nNow #scenario:slow')).toEqual({ ok: true })
    const session = get('t-a').session!
    expect(session).toMatchObject({ kind: 'background', folder, startedAt: NOW, permissionMode: 'acceptEdits', cliSessionId: expect.stringMatching(/^[0-9a-f-]{36}$/), pid: expect.any(Number) })
    expect(get('t-a')).toMatchObject({ status: 'progress', history: [expect.anything(), { text: 'Moved to In progress' }] })
    await until(() => calls().length === 1)
    const [call] = calls()
    expect(call!.args.slice(0, 3)).toEqual(['-p', '--output-format', 'json'])
    expect(flag(call!.args, '--session-id')).toBe(session.cliSessionId)
    expect(flag(call!.args, '--permission-mode')).toBe('acceptEdits')
    expect(flag(call!.args, '--append-system-prompt')).toBe(RUN_SYSTEM_PROMPT)
    expect(call!.cwd).toBe(folder)
    await runs.stop('t-a')
  })

  it('AC 3: a project that allows commands runs with auto', async () => {
    const { runs, get, calls } = await setup([task('t-a')], [project({ allowCommands: true })])
    await runs.start('t-a', 'x #scenario:slow')
    expect(get('t-a').session!.permissionMode).toBe('auto')
    await until(() => calls().length === 1)
    expect(flag(calls()[0]!.args, '--permission-mode')).toBe('auto')
    await runs.stop('t-a')
  })

  it('uses the title and details when no prompt is given, and puts the prompt on stdin, not in the arguments', async () => {
    const { runs, get, calls } = await setup([task('t-a', { title: 'Fix it', details: 'Now' })])
    await runs.start('t-a')
    expect(get('t-a').session!.prompt).toBe('Fix it\n\nNow')
    await until(() => calls().length === 1)
    expect(calls()[0]!.args).not.toContain('Fix it\n\nNow')
  })

  it('AC 6: with no Claude CLI it refuses with the Settings → Machine reason and starts nothing (negative)', async () => {
    const { runs, get, calls } = await setup([task('t-a')], [project()], { CC_CLAUDE_BIN: path.join(root, 'nowhere', 'claude') })
    const result = await runs.start('t-a', 'x')
    expect(result).toMatchObject({ ok: false, status: 422, error: `Couldn't start Claude: ${NO_CLI}`, reason: NO_CLI })
    expect(NO_CLI).toBe("the Claude CLI wasn't found. See Settings → Machine.")
    expect(get('t-a').status).toBe('pending')
    expect(get('t-a').session).toBeUndefined()
    expect(calls()).toEqual([])
  })

  it('refuses a task that has a conversation, is done, or belongs to an archived project, and a folder that is gone (negative)', async () => {
    const { runs, get } = await setup([task('t-had', { session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1 } }), task('t-done', { status: 'done' }), task('t-gone')], [project()])
    expect(await runs.start('t-had', 'x')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.start('t-done', 'x')).toMatchObject({ ok: false, status: 409 })
    expect(await runs.start('nope', 'x')).toMatchObject({ ok: false, status: 404 })
    expect(await runs.start('t-gone', '   ')).toMatchObject({ ok: false, status: 400 })
    expect(get('t-gone').session).toBeUndefined()
    const archived = await setup([task('t-a')], [project({ closedAt: 5 })])
    expect(await archived.runs.start('t-a', 'x')).toMatchObject({ ok: false, status: 409 })
    const missing = await setup([task('t-a')], [project({ folder: path.join(root, 'gone') })])
    expect(await missing.runs.start('t-a', 'x')).toMatchObject({ ok: false, status: 422, error: expect.stringContaining("Playground's folder isn't on this machine any more") })
  })

  it('a second start while the first is still starting is refused (negative)', async () => {
    const { runs, calls } = await setup([task('t-a')])
    const [first, second] = await Promise.all([runs.start('t-a', 'x #scenario:slow'), runs.start('t-a', 'x #scenario:slow')])
    expect([first.ok, second.ok].sort()).toEqual([false, true])
    await until(() => calls().length >= 1)
    expect(calls()).toHaveLength(1)
    await runs.stop('t-a')
  })

  it('a run that ends on its own forgets its pid and leaves the status to the follower', async () => {
    const { runs, get } = await setup([task('t-a')])
    await runs.start('t-a', 'x #scenario:finish')
    await until(() => get('t-a').session!.pid === undefined)
    expect(get('t-a')).toMatchObject({ status: 'progress', session: { cliSessionId: expect.any(String) } })
    expect(get('t-a').session!.stopped).toBeUndefined()
  })

  it('a run that fails is logged with its exit code, never its output', async () => {
    const { runs, get, log } = await setup([task('t-a')])
    await runs.start('t-a', 'secret words #scenario:error')
    await until(() => get('t-a').session!.pid === undefined)
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/ended with exit code 1$/))
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
  })
})

describe('stop', () => {
  it('AC 4: ends the process, moves the task to the top of Waiting with "Stopped by you", and a second Stop is refused', async () => {
    const { runs, get } = await setup([task('t-a'), task('t-w', { status: 'waiting', order: 500 })])
    await runs.start('t-a', 'x #scenario:slow')
    const { pid } = get('t-a').session!
    expect(isAlive(pid!)).toBe(true)
    expect(await runs.stop('t-a')).toEqual({ ok: true })
    expect(isAlive(pid!)).toBe(false)
    const stopped = get('t-a')
    expect(stopped).toMatchObject({ status: 'waiting', order: 500 - 1024, history: expect.arrayContaining([{ at: NOW, status: 'waiting', text: 'Stopped by you' }]) })
    expect(stopped.session).toMatchObject({ stopped: { by: 'you', at: NOW }, cliSessionId: expect.any(String) })
    expect(stopped.session!.pid).toBeUndefined()
    expect(await runs.stop('t-a')).toMatchObject({ ok: false, status: 409, error: NOT_RUNNING })
  })

  it('CR07.05-02: two Stops at once end the run once; the second is refused', async () => {
    const { runs } = await setup([task('t-a')])
    await runs.start('t-a', 'x #scenario:slow')
    const results = await Promise.all([runs.stop('t-a'), runs.stop('t-a', { by: 'archive' })])
    expect(results.map((r) => r.ok).sort()).toEqual([false, true])
    expect(results.find((r) => !r.ok)).toMatchObject({ status: 409, error: NOT_RUNNING })
  })

  it('CR07.05-04: Stop ends a child process of the run too (AC 4)', async () => {
    const childPidFile = path.join(root, 'child-stop.pid')
    rmSync(childPidFile, { force: true })
    const { runs } = await setup([task('t-a')], [project()], {}, { childPidFile })
    await runs.start('t-a', 'x #scenario:slow')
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

  /** A process that outlives the test's Runs, as the run of a server that restarted. */
  function stray(): number {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
    child.unref()
    strays.push(child.pid!)
    spawnedAt.set(child.pid!, Date.now())
    return child.pid!
  }
  /** A run record whose process started just now, as one the previous server started would have. */
  const recorded = (id: string, pid: number) => running(id, pid, { session: { kind: 'background', folder, prompt: id, startedAt: Date.now(), cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits', pid } })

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
    const { runs, get } = await setup([recorded('t-later', other)], [project()], {}, { startTime: async () => Date.now() + 60_000 })
    await runs.adopt()
    expect(get('t-later').session!.pid).toBeUndefined()
    expect(isAlive(other)).toBe(true)
  })

  it('CR07.05-01: a start time that cannot be read means not adopted, and not killed (negative)', async () => {
    const other = stray()
    const { runs, get } = await setup([recorded('t-blind', other)], [project()], {}, { startTime: async () => undefined })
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
    const { store, runs, get } = await setup([task('t-a')], [project()], {}, { childPidFile })
    await runs.start('t-a', 'x #scenario:slow')
    const { pid } = get('t-a').session!
    await until(() => existsSync(childPidFile) && readFileSync(childPidFile, 'utf8') !== '')
    const child = Number(readFileSync(childPidFile, 'utf8'))
    const hooks = projectHooks(store, runs.stop, () => undefined)
    runCommand(store, { type: 'project.delete', payload: { id: 'p-play' }, expect: { rev: 1 } }, NOW, hooks)
    await until(() => !isAlive(pid!))
    await until(() => !isAlive(child))
    await until(() => store.get().pendingDeletes[0]!.tasks![0]!.session!.stopped !== undefined)
    expect(store.get().pendingDeletes[0]!.tasks![0]).toMatchObject({ status: 'waiting', session: { stopped: { by: 'delete' } } })
  })
})

describe('T07.06 reply', () => {
  /** A task whose run finished once, so the stub has a transcript to resume: Waiting with a question, as the follower leaves it. */
  async function answered(over: Partial<Task['session']> = {}, archived = false, env: Record<string, string> = {}, extra: { replyGraceMs?: number } = {}) {
    const made = await setup([task('t-a')], [project()], env, extra)
    await made.runs.start('t-a', 'First #scenario:ask')
    await until(() => made.get('t-a').session!.pid === undefined)
    made.store.apply((draft) => {
      const t = draft.tasks[0]!
      t.status = 'waiting'
      Object.assign(t.session!, { question: 'Which one?', askedAt: 5, ...over })
      if (archived) draft.projects[0]!.closedAt = 9
      return true
    })
    return made
  }

  it('BUG-078 reply sets repliedAt on the session', async () => {
    const { runs, get } = await answered()
    expect(await runs.reply('t-a', 'go on #scenario:slow')).toEqual({ ok: true })
    expect(get('t-a').session!.repliedAt).toBe(NOW)
    await runs.stop('t-a')
  })

  it('BUG-078 a run that fails after a reply still goes to Waiting with the reason (TQ-006 A)', async () => {
    const { runs, get } = await answered({}, false, { CC_CLAUDE_HOME: home })
    expect(await runs.reply('t-a', 'go on #scenario:slow')).toEqual({ ok: true })
    await new Promise((r) => setTimeout(r, 300))
    // The resumed run dies on its own after working: its failure does not look at repliedAt.
    process.kill(get('t-a').session!.pid!)
    await until(() => get('t-a').session!.failed !== undefined)
    expect(get('t-a')).toMatchObject({ status: 'waiting', session: { failed: { exitCode: expect.anything() } } })
    expect(get('t-a').session!.failed!.reason).toBeTruthy()
  })

  it('AC 2: resumes the same session id in the same folder, moves the task to In progress and records the new process', async () => {
    const { runs, get, calls } = await answered()
    const id = get('t-a').session!.cliSessionId!
    expect(await runs.reply('t-a', 'use exponential\nbackoff #scenario:slow')).toEqual({ ok: true })
    const session = get('t-a').session!
    expect(get('t-a').status).toBe('progress')
    expect(session).toMatchObject({ pid: expect.any(Number), runStartedAt: NOW, cliSessionId: id })
    expect(session.question).toBeUndefined()
    await until(() => calls().length === 2)
    const call = calls()[1]!
    expect(flag(call.args, '--resume')).toBe(id)
    expect(call.args).not.toContain('--session-id')
    expect(call.cwd).toBe(folder)
    expect(call.args).not.toContain('use exponential\nbackoff #scenario:slow')
    await runs.stop('t-a')
  })

  it.each(['you', 'archive'] as const)('AC 7: a run stopped by %s is resumed, `stopped` is cleared and the follower may follow it again', async (by) => {
    const { runs, get } = await answered({ stopped: { by, at: 4 } })
    expect(await runs.reply('t-a', 'go on #scenario:slow')).toEqual({ ok: true })
    expect(get('t-a').session!.stopped).toBeUndefined()
    expect(get('t-a').session!.pid).toBeDefined()
    await runs.stop('t-a')
  })

  it('T13.11 a resume that fails after the usual wait is still refused when the wait is longer (test mode, CC_REPLY_GRACE_MS)', async () => {
    vi.stubEnv('CC_STUB_RESUME_DELAY_MS', String(REPLY_GRACE_MS + 700))
    try {
      const { runs, get } = await answered({}, false, {}, { replyGraceMs: REPLY_GRACE_MS + 4000 })
      const before = structuredClone(get('t-a'))
      expect(await runs.reply('t-a', 'hello #scenario:error')).toMatchObject({ ok: false, status: 422, reason: 'The stub was asked to fail (#scenario:error)' })
      expect(get('t-a')).toEqual(before)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('AC 6: a session that cannot be resumed fails, says why and changes nothing (negative)', async () => {
    const { runs, get } = await answered()
    const before = structuredClone(get('t-a'))
    const result = await runs.reply('t-a', 'hello #scenario:error')
    expect(result).toMatchObject({ ok: false, status: 422, error: "Couldn't send your reply: The stub was asked to fail (#scenario:error)", reason: 'The stub was asked to fail (#scenario:error)' })
    expect(get('t-a')).toEqual(before)
  })

  it('409 while the run is alive (negative), and nothing is started twice', async () => {
    const { runs, calls } = await answered()
    await runs.reply('t-a', 'one #scenario:slow')
    expect(await runs.reply('t-a', 'two')).toMatchObject({ ok: false, status: 409, error: 'Claude is still working on this task.' })
    await until(() => calls().length === 2)
    expect(calls()).toHaveLength(2)
    await runs.stop('t-a')
  })

  it('refuses empty text, a desktop conversation, an archived project and a missing folder, and starts nothing (negative)', async () => {
    const { runs, calls } = await answered()
    expect(await runs.reply('t-a', '  ')).toMatchObject({ ok: false, status: 400 })
    const desktop = await setup([task('t-d', { status: 'waiting', session: { kind: 'desktop', folder, prompt: 'x', startedAt: 1, cliSessionId: 'sid-d' } })])
    expect(await desktop.runs.reply('t-d', 'hi')).toMatchObject({ ok: false, status: 409 })
    const archived = await answered({}, true)
    expect(await archived.runs.reply('t-a', 'hi')).toMatchObject({ ok: false, status: 409, error: expect.stringContaining('archived') })
    const gone = await answered({ folder: path.join(root, 'nowhere') })
    expect(await gone.runs.reply('t-a', 'hi')).toMatchObject({ ok: false, error: expect.stringContaining("Couldn't send your reply:") })
    expect(await runs.reply('missing', 'hi')).toMatchObject({ ok: false, status: 404 })
    expect(calls()).toHaveLength(3) // only the first prompt of each of the three tasks that were set up
  })
})

describe('T07.07 a run that fails on its own', () => {
  const homed = { CC_CLAUDE_HOME: home }
  /** A `claude` that prints `stdout` and `stderr`, then exits with `code`. */
  const fake = (name: string, { stdout = '', stderr = '', code = 1 }: { stdout?: string; stderr?: string; code?: number }) => {
    const file = path.join(root, `${name}.mjs`)
    writeFileSync(file, `process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write(${JSON.stringify(stdout)}); process.stderr.write(${JSON.stringify(stderr)}); process.exit(${code}) })\n`)
    return file
  }

  it('T07.07 a run that exits non-zero on its own stores failed with the error text and leaves In progress (AC 7)', async () => {
    const { runs, get } = await setup([task('t-a')], [project()], homed)
    await runs.start('t-a', 'Fix it #scenario:error')
    await until(() => get('t-a').session!.failed !== undefined)
    const { session } = get('t-a')
    expect(session!.failed).toEqual({ at: NOW, reason: 'The stub was asked to fail (#scenario:error).', exitCode: 1 })
    expect(session!.pid).toBeUndefined()
    // Claude did nothing: back to Pending (TQ-006 A, assumed).
    expect(get('t-a').status).toBe('pending')
    expect(get('t-a').history.at(-1)).toMatchObject({ status: 'pending', text: 'Moved to Pending after Claude failed' })
  })

  it('T07.07 a run that failed after working goes to Waiting for you', async () => {
    const { runs, get } = await setup([task('t-a')], [project()], homed)
    await runs.start('t-a', 'Fix it #scenario:error-midway')
    await until(() => get('t-a').session!.failed !== undefined)
    expect(get('t-a').status).toBe('waiting')
    expect(get('t-a').session!.failed!.reason).toBe('The stub failed after working (#scenario:error-midway).')
  })

  it('T07.07 the reason falls back to the last stderr line, then to the exit code, trimmed to 200 characters', async () => {
    const cases: [string, Parameters<typeof fake>[1], string][] = [
      ['stderr', { stderr: 'warming up\nnot logged in\n' }, 'not logged in'],
      ['code', { code: 3 }, 'Claude exited with code 3'],
      ['long', { stderr: 'x'.repeat(400) }, 'x'.repeat(200)],
      ['not-error', { stdout: '{"is_error":false,"result":"fine"}', stderr: 'crashed' }, 'crashed'],
    ]
    for (const [name, output, reason] of cases) {
      const { runs, get } = await setup([task('t-a')], [project()], { ...homed, CC_CLAUDE_BIN: fake(name, output) })
      await runs.start('t-a', 'Fix it')
      await until(() => get('t-a').session!.failed !== undefined)
      expect(get('t-a').session!.failed).toMatchObject({ reason, exitCode: output.code ?? 1 })
      expect(get('t-a').session!.failed!.reason).not.toContain('Fix it')
    }
  })

  it('T07.07 exit 0 and stopped runs never set failed (AC 8)', async () => {
    const done = await setup([task('t-a')], [project()], homed)
    await done.runs.start('t-a', 'All good #scenario:finish')
    await until(() => done.get('t-a').session!.pid === undefined)
    expect(done.get('t-a').session!.failed).toBeUndefined()

    for (const by of ['you', 'archive', 'delete'] as const) {
      const { runs, get } = await setup([task('t-a')], [project()], homed)
      await runs.start('t-a', 'Long #scenario:slow')
      await runs.stop('t-a', { by })
      await new Promise((r) => setTimeout(r, 200))
      expect(get('t-a').session!.failed).toBeUndefined()
      expect(get('t-a').session!.stopped?.by).toBe(by)
    }
  })

  it('T07.07 a task Juan moved by hand stays where he put it, with the failure recorded', async () => {
    const { runs, get, store } = await setup([task('t-a')], [project()], homed)
    await runs.start('t-a', 'Fix it #scenario:slow')
    store.apply((draft) => {
      draft.tasks[0]!.status = 'review'
      draft.tasks[0]!.session!.manualMoveAt = NOW + 1
      return true
    })
    process.kill(get('t-a').session!.pid!)
    await until(() => get('t-a').session!.failed !== undefined)
    expect(get('t-a').status).toBe('review')
  })

  it('T07.07 starting again clears failed: a reply, and Start in Claude on a failed start (AC 9)', async () => {
    const { runs, get } = await setup([task('t-a')], [project()], homed)
    await runs.start('t-a', 'Fix it #scenario:error-midway')
    await until(() => get('t-a').session!.failed !== undefined)
    expect(get('t-a').status).toBe('waiting')
    expect(await runs.reply('t-a', 'go on #scenario:slow')).toEqual({ ok: true })
    expect(get('t-a').session!.failed).toBeUndefined()
    await runs.stop('t-a')

    const again = await setup([task('t-b')], [project()], homed)
    await again.runs.start('t-b', 'Fix it #scenario:error')
    await until(() => again.get('t-b').session!.failed !== undefined)
    expect(again.get('t-b').status).toBe('pending')
    // A failed start is not a conversation: Start in Claude begins a new session.
    expect(await again.runs.start('t-b', 'Fix it #scenario:slow')).toEqual({ ok: true })
    expect(again.get('t-b').session!.failed).toBeUndefined()
    expect(again.get('t-b').status).toBe('progress')
    await again.runs.stop('t-b')
  })
})
