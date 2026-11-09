import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createFollower } from '../server/claude/follower.ts'
import { createHookFeed } from '../server/claude/hooks/events.ts'
import type { HookFeed } from '../server/claude/hooks/events.ts'
import type { Follower } from '../server/claude/follower.ts'
import { fileBackend } from '../server/store/backend.ts'
import { openStore } from '../server/store/store.ts'
import type { Store } from '../server/store/store.ts'
import type { LiveMessage, SessionEvent } from '../shared/live.ts'
import type { Project, Task, TaskSession } from '../shared/model.ts'
import { appendLines, projectDirName, REPLIES, transcriptWriter } from './fixtures/claude-lines.mjs'
import type { TranscriptLine } from './fixtures/claude-lines.mjs'
import { tempFolder } from './fixtures/sandbox.ts'
import { project, task } from './store-builders.ts'

/** A project folder in temp, a Claude home and a desktop folder, a store and a follower on them (R-Q-3). */
export interface Harness {
  root: string
  cwd: string
  home: string
  store: Store
  follower: Follower
  /** What the hook endpoint would have heard (T12.04). */
  hooks: HookFeed
  /** The pauses the follower asked for between record reads after a hook event; they pass at once. `onWait` runs at each one. */
  waits: number[]
  onWait?: (n: number) => void
  live: LiveMessage[]
  events: SessionEvent[]
  /** The time the follower sees; move it to let a desktop session look stalled. */
  clock: { now: number }
  /** Adds a project and its tasks to the store. */
  seed(projects: Project[], tasks: Task[]): void
  /** A linked task in a project: its session has a CLI id, and the transcript is not written until you say. */
  linked(id: string, over?: Partial<Task>, session?: Partial<TaskSession>): Task
  /** Appends lines to a session's transcript, then dates the file `at`. */
  say(sessionId: string, what: 'user' | 'work' | 'ask' | 'finish' | 'needs-input', at: number, options?: { text?: string; entrypoint?: 'sdk-cli' | 'claude-desktop'; cwd?: string }): void
  /** Writes a desktop session record. */
  record(n: number, fields: { cliSessionId?: string; createdAt: number; cwd?: string }): void
  poll(): Promise<void>
  task(id: string): Task
  close(): Promise<void>
}

export const T0 = Date.now() - 600_000

export async function createHarness(): Promise<Harness> {
  const root = tempFolder('cc-follow-')
  const cwd = path.join(root, 'work')
  const home = path.join(root, 'claude')
  const desktop = path.join(root, 'desktop')
  mkdirSync(cwd, { recursive: true })
  mkdirSync(path.join(desktop, 'claude-code-sessions', 'a', 'o'), { recursive: true })
  const store = await openStore(fileBackend(path.join(root, 'data'), { log: () => undefined }))
  const live: LiveMessage[] = []
  const events: SessionEvent[] = []
  const clock = { now: Date.now() }
  const hooks = createHookFeed(T0 - 1)
  const waits: number[] = []
  const harness: { onWait?: (n: number) => void } = {}
  const wait = async (ms: number) => {
    waits.push(ms)
    harness.onWait?.(waits.length)
  }
  const follower = createFollower({ store, home, desktopDir: () => desktop, publishLive: (m) => live.push(m), publishEvent: (e) => events.push(e), hooks, wait, now: () => clock.now, log: (m) => console.error(m) })
  let records = 0
  const writers = new Map<string, ReturnType<typeof transcriptWriter>>()

  return {
    root,
    cwd,
    home,
    store,
    follower,
    hooks,
    waits,
    set onWait(fn: ((n: number) => void) | undefined) {
      harness.onWait = fn
    },
    live,
    events,
    clock,
    seed(projects, tasks) {
      store.apply((d) => {
        d.projects.push(...projects)
        d.tasks.push(...tasks)
      })
    },
    linked(id, over = {}, session = {}) {
      const t = task({ id, projectId: 'p', status: 'progress', session: { kind: 'desktop', folder: cwd, prompt: `Prompt ${id}`, startedAt: T0, cliSessionId: `cli-${id}`, ...session }, ...over })
      store.apply((d) => {
        if (!d.projects.some((p) => p.id === 'p')) d.projects.push(project('p', { folder: cwd }))
        d.tasks.push(t)
      })
      return t
    },
    say(sessionId, what, at, options = {}) {
      const dir = path.join(home, 'projects', projectDirName(options.cwd ?? cwd))
      mkdirSync(dir, { recursive: true })
      const file = path.join(dir, `${sessionId}.jsonl`)
      let w = writers.get(sessionId)
      if (!w) writers.set(sessionId, (w = transcriptWriter({ sessionId, cwd: options.cwd ?? cwd, entrypoint: options.entrypoint ?? 'sdk-cli' })))
      let lines: TranscriptLine[]
      if (what === 'user') lines = [w.user(options.text ?? 'Go')]
      else if (what === 'work') {
        const read = w.toolUse('Read', { file_path: path.join(cwd, 'README.md') })
        lines = [read, w.toolResult(read, 'ok'), w.toolUse('Grep', { pattern: 'x' })]
      } else lines = [w.text(options.text ?? REPLIES[what])]
      appendLines(file, lines)
      utimesSync(file, new Date(at), new Date(at))
    },
    record(n, { cliSessionId, createdAt, cwd: where = cwd }) {
      const id = `local_${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
      const dir = path.join(desktop, 'claude-code-sessions', 'a', 'o')
      writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ sessionId: id, cliSessionId, cwd: where, createdAt }))
      // The listing of a folder is cached by its modified time, which Windows can leave unchanged for a moment.
      const bumped = new Date(Date.now() + ++records * 1000)
      utimesSync(dir, bumped, bumped)
    },
    poll: () => follower.nudge(),
    task: (id) => store.get().tasks.find((t) => t.id === id)!,
    async close() {
      await follower.stop()
      await store.close()
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    },
  }
}
