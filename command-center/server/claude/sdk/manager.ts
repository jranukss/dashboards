/**
 * The chat session manager (ADR-014, ADR-016, architecture §5.1): starts or resumes the Claude process of a session
 * record through the Agent SDK, keeps messages going to it in order, turns what it streams into `ChatItem`s, and
 * closes it when told to or when it has sat idle. Only one process ever owns a Claude session id (the lock).
 *
 * A message sent while a turn runs waits here and is delivered when the turn ends, so "queued" is true and the
 * order is ours. A permission or question request is held by the prompt registry until Juan answers; the session is
 * `waiting` meanwhile. Task status (T15.06) and the routes (T15.07) build on this and are not here.
 */
import type { Options, Query } from '@anthropic-ai/claude-agent-sdk'
import type { ChatItem } from '../../../shared/chat.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { resolveFolder } from '../../host/folders.ts'
import { claudeBin } from '../../host/locate.ts'
import type { ClaudeBin } from '../../host/locate.ts'
import { claudeHome, hostEnv } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import type { Store } from '../../store/store.ts'
import type { LiveMap } from '../live.ts'
import type { Owned } from '../owned.ts'
import type { SessionLock } from '../sessions/lock.ts'
import { MISSING_REASON, refused } from '../start.ts'
import type { Refusal } from '../start.ts'
import { findTranscript } from '../transcript.ts'
import { claudeEnv } from './env.ts'
import { createInbox, userMessage } from './inbox.ts'
import type { Inbox } from './inbox.ts'
import { createNormalizer } from './normalize.ts'
import type { Normalizer } from './normalize.ts'
import { createPromptRegistry } from './prompts.ts'
import type { AnswerResult, PendingPrompt, PromptReply } from './prompts.ts'
import { loadQuery } from './query.ts'
import type { QueryImpl } from './query.ts'
import { createClaudeSpawner } from './spawn.ts'
import type { ClaudeSpawner } from './spawn.ts'

/** A chat process with no turn running and no prompt pending is closed after this long (architecture §5.1). */
export const IDLE_CLOSE_MS = 10 * 60 * 1000

/** What a general conversation may use (R-CL-41), plus the tool Claude asks its questions with. */
export const READ_ONLY_TOOLS = ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'AskUserQuestion']

export type OpenResult = { ok: true } | Refusal

export interface ManagerDeps {
  store: Store
  lock: SessionLock
  owned: Owned
  /** Live details of task sessions, by task id. Sessions of a project or of no task have none. */
  live?: LiveMap
  host?: HostEnv
  /** Every item a session shows, new or replaced (same `id`). */
  onItem?: (sessionId: string, item: ChatItem) => void
  now?: () => number
  idleMs?: number
  log?: (message: string) => void
  /** Replaced in tests. */
  queryImpl?: () => Promise<QueryImpl>
  createSpawner?: typeof createClaudeSpawner
  locate?: (host: HostEnv) => ClaudeBin
}

export interface ChatManager {
  /** Takes the session's lock and starts (new session) or resumes (it has a transcript) its Claude process. */
  open(sessionId: string): Promise<OpenResult>
  /** Opens the session if needed and sends `text`: now, or after the running turn and the messages already waiting. */
  send(sessionId: string, text: string): Promise<OpenResult>
  /** Ends the running turn; the process stays open. False when no turn is running. */
  interrupt(sessionId: string): Promise<boolean>
  /** Ends the inbox, stops the process (its tree after 3 s) and gives the lock back. */
  close(sessionId: string): Promise<void>
  /** Passes Juan's reply to the request Claude is waiting on. */
  answer(sessionId: string, promptId: string, reply: PromptReply): Promise<AnswerResult>
  /** The requests waiting for Juan, oldest first. Memory only: they are gone when the process is. */
  prompts(sessionId: string): PendingPrompt[]
  isOpen(sessionId: string): boolean
  /** The items shown so far by the open session (empty when it is not open), for a view that connects late. */
  items(sessionId: string): ChatItem[]
}

type YouItem = Extract<ChatItem, { kind: 'you' }>

interface Runtime {
  session: ClaudeSession
  query: Query
  inbox: Inbox
  spawner: ClaudeSpawner
  normalizer: Normalizer
  items: ChatItem[]
  turnRunning: boolean
  turnStartedAt: number
  activity?: string
  /** Messages sent during a turn, delivered one per turn once it ends. */
  waiting: Array<{ item: YouItem; text: string }>
  idle?: NodeJS.Timeout
  closing?: Promise<void>
  /** The process ended on its own; nothing about the session changes from the prompts now. */
  dead?: true
}

const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That session is not here any more.' }

export function createChatManager(deps: ManagerDeps): ChatManager {
  const { store, lock, owned, live, onItem, log = () => {} } = deps
  const host = deps.host ?? hostEnv()
  const now = deps.now ?? Date.now
  const idleMs = deps.idleMs ?? IDLE_CLOSE_MS
  const makeSpawner = deps.createSpawner ?? createClaudeSpawner
  const locate = deps.locate ?? claudeBin
  const queryImpl = deps.queryImpl ?? (() => loadQuery(host.env))
  const runtimes = new Map<string, Runtime>()
  const opening = new Map<string, Promise<OpenResult>>()

  /** A request came or went: the session is waiting while one is pending, and shows the oldest one's line. */
  function promptsChanged(sessionId: string, pending: PendingPrompt[], line: string | undefined) {
    const rt = runtimes.get(sessionId)
    if (!rt || rt.closing || rt.dead) return
    if (pending.length) patch(sessionId, { state: 'waiting', question: line })
    else patch(sessionId, { state: rt.turnRunning ? 'working' : 'idle', question: undefined })
  }

  const prompts = createPromptRegistry({
    onChange: promptsChanged,
    now,
    setMode: async (sessionId, mode) => {
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing || rt.dead) return
      await rt.query.setPermissionMode(mode)
      patch(sessionId, { permissionMode: mode })
    },
  })

  const taskOf = (rt: Runtime) => (rt.session.owner.kind === 'task' ? rt.session.owner.taskId : undefined)

  /** Sets `fields` on the session record; a field given as undefined is removed. */
  function patch(sessionId: string, fields: Partial<ClaudeSession>) {
    store.apply((draft) => {
      const session = draft.sessions.find((s) => s.id === sessionId)
      if (!session) return
      const record = session as unknown as Record<string, unknown>
      for (const [key, value] of Object.entries(fields)) {
        if (value === undefined) delete record[key]
        else record[key] = value
      }
      session.updatedAt = now()
    })
  }

  function emit(rt: Runtime, item: ChatItem) {
    const at = rt.items.findIndex((i) => i.id === item.id)
    if (at >= 0) rt.items[at] = item
    else rt.items.push(item)
    onItem?.(rt.session.id, item)
  }

  function setLive(rt: Runtime) {
    const taskId = taskOf(rt)
    if (!live || !taskId) return
    live.set(taskId, { state: 'working', startedAt: rt.turnStartedAt, lastActivityAt: now(), ...(rt.activity ? { activity: rt.activity } : {}) })
  }

  /** Starts a turn: the message goes to Claude now. */
  function deliver(rt: Runtime, text: string) {
    clearTimeout(rt.idle)
    rt.turnRunning = true
    rt.turnStartedAt = now()
    rt.activity = undefined
    patch(rt.session.id, { state: 'working', lastActivityAt: rt.turnStartedAt, error: undefined })
    setLive(rt)
    rt.inbox.push(userMessage(text))
  }

  function armIdle(rt: Runtime) {
    clearTimeout(rt.idle)
    if (rt.turnRunning || rt.waiting.length || rt.closing) return
    rt.idle = setTimeout(() => {
      log(`Closing the idle Claude process of session ${rt.session.id}`)
      void closeRuntime(rt, 'idle')
    }, idleMs)
    rt.idle.unref?.()
  }

  function onTurnEnded(rt: Runtime, ended: { isError: boolean; interrupted: boolean; text: string; error?: string }) {
    rt.turnRunning = false
    rt.activity = undefined
    const next = rt.waiting.shift()
    patch(rt.session.id, {
      lastActivityAt: now(),
      state: next ? 'working' : ended.isError ? 'failed' : 'idle',
      error: ended.isError ? ended.error : undefined,
      ...(ended.isError || ended.interrupted ? {} : { finalText: ended.text }),
    })
    const taskId = taskOf(rt)
    if (taskId) live?.set(taskId, undefined)
    if (next) {
      const delivered: YouItem = { kind: 'you', id: next.item.id, at: next.item.at, text: next.text }
      emit(rt, delivered)
      deliver(rt, next.text)
    } else {
      armIdle(rt)
    }
  }

  async function read(rt: Runtime) {
    try {
      for await (const message of rt.query) {
        if (rt.closing) return
        const step = rt.normalizer.handle(message)
        for (const item of step.items) emit(rt, item)
        if (step.activity !== undefined && (step.activity ?? undefined) !== rt.activity) {
          rt.activity = step.activity ?? undefined
          if (rt.turnRunning) setLive(rt)
        }
        if (step.ended) onTurnEnded(rt, step.ended)
      }
      if (!rt.closing) died(rt, 'Claude stopped unexpectedly.')
    } catch (error) {
      if (!rt.closing) died(rt, error instanceof Error && error.message ? error.message : 'Claude stopped unexpectedly.')
    }
  }

  /** The process ended without being asked to: say so, free everything, and let the next send resume the session. */
  function died(rt: Runtime, reason: string) {
    log(`The Claude process of session ${rt.session.id} ended: ${reason}`)
    emit(rt, rt.normalizer.error(reason))
    rt.dead = true
    prompts.cancelAll(rt.session.id)
    patch(rt.session.id, { state: 'failed', error: reason, question: undefined, lastActivityAt: now() })
    void rt.spawner.stop().catch(() => false)
    release(rt)
  }

  function release(rt: Runtime) {
    clearTimeout(rt.idle)
    rt.inbox.end()
    owned.release(rt.session.id)
    lock.release(rt.session.claudeSessionId, 'chat')
    const taskId = taskOf(rt)
    if (taskId) live?.set(taskId, undefined)
    if (runtimes.get(rt.session.id) === rt) runtimes.delete(rt.session.id)
  }

  function closeRuntime(rt: Runtime, why: 'user' | 'idle'): Promise<void> {
    rt.closing ??= (async () => {
      clearTimeout(rt.idle)
      prompts.cancelAll(rt.session.id)
      rt.inbox.end()
      await rt.spawner.stop().catch(() => false)
      try {
        rt.query.close()
      } catch {
        // Already closed.
      }
      release(rt)
      patch(rt.session.id, { state: why === 'idle' ? 'idle' : 'stopped', question: undefined })
    })()
    return rt.closing
  }

  /** The name a refusal uses for the session's folder: its project's, else the session's own title. */
  function projectName(session: ClaudeSession): string {
    const data = store.get()
    const owner = session.owner
    const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? data.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
    return data.projects.find((p) => p.id === projectId)?.name ?? session.title
  }

  function optionsFor(session: ClaudeSession, cwd: string, exe: string, spawner: ClaudeSpawner, resume: boolean): Options {
    return {
      pathToClaudeCodeExecutable: exe,
      spawnClaudeCodeProcess: (spawnOptions) => spawner.spawn(spawnOptions),
      cwd,
      ...(resume ? { resume: session.claudeSessionId } : { sessionId: session.claudeSessionId }),
      permissionMode: session.permissionMode,
      ...(session.model ? { model: session.model } : {}),
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      settingSources: ['user', 'project', 'local'],
      includePartialMessages: true,
      env: claudeEnv(host.env, host.platform),
      supportedDialogKinds: [],
      onUserDialog: async () => ({ behavior: 'cancelled' }),
      canUseTool: prompts.canUseTool(session.id, cwd),
      ...(session.readOnly ? { tools: READ_ONLY_TOOLS, allowedTools: READ_ONLY_TOOLS } : {}),
    }
  }

  async function start(sessionId: string): Promise<OpenResult> {
    const session = store.get().sessions.find((s) => s.id === sessionId)
    if (!session) return NOT_HERE
    const folder = await resolveFolder(session.cwd)
    if (!folder.ok) return refused(MISSING_REASON[folder.reason](projectName(session)))
    const bin = locate(host)
    if (!bin.found) return refused("Claude Code isn't installed on this machine")
    const taken = lock.acquire(session.claudeSessionId, 'chat')
    if (!taken.ok) return { ok: false, status: 409, error: taken.reason, reason: taken.reason }

    const spawner = makeSpawner({ exe: bin.path, host })
    try {
      const transcript = await findTranscript(session.claudeSessionId, claudeHome(host).path)
      const inbox = createInbox()
      const query = (await queryImpl())({ prompt: inbox, options: optionsFor(session, folder.path, bin.path, spawner, transcript !== undefined) })
      const rt: Runtime = { session, query, inbox, spawner, normalizer: createNormalizer({ sessionId, now }), items: [], turnRunning: false, turnStartedAt: 0, waiting: [] }
      runtimes.set(sessionId, rt)
      patch(sessionId, { view: 'chat', state: 'idle' })
      if (spawner.pid !== undefined) await owned.register(sessionId, spawner.pid)
      void read(rt)
      armIdle(rt)
      return { ok: true }
    } catch (error) {
      lock.release(session.claudeSessionId, 'chat')
      runtimes.delete(sessionId)
      log(`Could not start Claude for session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
      return refused("Claude couldn't be started")
    }
  }

  async function open(sessionId: string): Promise<OpenResult> {
    for (;;) {
      const rt = runtimes.get(sessionId)
      if (rt?.closing) {
        await rt.closing
        continue
      }
      if (rt) return { ok: true }
      const pending = opening.get(sessionId)
      if (pending) return pending
      const attempt = start(sessionId).finally(() => opening.delete(sessionId))
      opening.set(sessionId, attempt)
      return attempt
    }
  }

  return {
    open,

    async send(sessionId, text) {
      if (typeof text !== 'string' || !text.trim()) return { ok: false, status: 400, error: 'Write a message first.' }
      for (;;) {
        const opened = await open(sessionId)
        if (!opened.ok) return opened
        const rt = runtimes.get(sessionId)
        // A close that began between the open and here: open again.
        if (!rt || rt.closing) continue
        if (rt.turnRunning || rt.waiting.length) {
          const item = rt.normalizer.you(text, true) as YouItem
          rt.waiting.push({ item, text })
          emit(rt, item)
        } else {
          emit(rt, rt.normalizer.you(text))
          deliver(rt, text)
        }
        return { ok: true }
      }
    },

    async interrupt(sessionId) {
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing || !rt.turnRunning) return false
      await rt.query.interrupt().catch(() => undefined)
      return true
    },

    async close(sessionId) {
      await opening.get(sessionId)?.catch(() => undefined)
      const rt = runtimes.get(sessionId)
      if (rt) await closeRuntime(rt, 'user')
    },

    answer: (sessionId, promptId, reply) => prompts.answer(sessionId, promptId, reply),
    prompts: (sessionId) => prompts.pending(sessionId),
    isOpen: (sessionId) => runtimes.has(sessionId),
    items: (sessionId) => [...(runtimes.get(sessionId)?.items ?? [])],
  }
}
