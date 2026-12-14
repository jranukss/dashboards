/**
 * The chat session manager (ADR-014, ADR-016, architecture §5.1): starts or resumes the Claude process of a session
 * record through the Agent SDK, keeps messages going to it in order, turns what it streams into `ChatItem`s, and
 * closes it when told to or when it has sat idle. Only one process ever owns a Claude session id (the lock).
 *
 * A message sent while a turn runs waits here and is delivered when the turn ends, so "queued" is true and the
 * order is ours. When the turn ends by Stop or an error, or the process dies or is closed, the messages still waiting
 * turn Paused (T15.10): they are held here, in memory, and go to Claude only when Juan sends, resumes or starts a
 * turn himself (which lifts the pause). A permission or question request is held by the prompt registry until Juan answers; the session is
 * `waiting` meanwhile. What the session does to its task's status (T15.06) goes through `taskTransition` and the
 * follower's write path, and the events that tell Juan leave through `publishEvent`. The routes (T15.07) and the stream are `server/routes/sessions.ts`
 * and `server/http/sse.ts`; this file tells them what changed through `onItem`, `onLive` and `onPrompts`.
 */
import type { Options, Query } from '@anthropic-ai/claude-agent-sdk'
import type { CancelReason, ChatItem, Turned } from '../../../shared/chat.ts'
import type { LiveEntry, SessionEvent, SessionLive } from '../../../shared/live.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { inArchivedProject } from '../../../shared/sessions.ts'
import { resolveFolder } from '../../host/folders.ts'
import { claudeBin } from '../../host/locate.ts'
import type { ClaudeBin } from '../../host/locate.ts'
import { hostEnv } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import type { Store } from '../../store/store.ts'
import type { LiveMap } from '../live.ts'
import type { Owned } from '../owned.ts'
import type { SessionLock } from '../sessions/lock.ts'
import { MISSING_REASON, refused } from '../start.ts'
import type { Refusal } from '../start.ts'
import { markTaskStopped } from '../sessions/ownerStop.ts'
import { taskTransition } from '../sessions/taskStatus.ts'
import type { PendingRequest, TurnEnd } from '../sessions/taskStatus.ts'
import { asksSomething } from '../status.ts'
import { writeTransitions } from '../taskWrite.ts'
import { findTranscript } from '../transcript.ts'
import { sessionAccount } from '../accounts/launch.ts'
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

/** `CC_CHAT_IDLE_MS` (tests and QA), else ten minutes. */
export function chatIdleMsFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const given = /^\d+$/.test(env.CC_CHAT_IDLE_MS ?? '') ? Number(env.CC_CHAT_IDLE_MS) : 0
  return given > 0 ? given : IDLE_CLOSE_MS
}

/** A queued message being edited is held for this long; the page renews it while the edit box is open (T15.11, Q-075 A). */
export const HOLD_MS = 120_000

/** What a general conversation may use (R-CL-41), plus the tool Claude asks its questions with. */
export const READ_ONLY_TOOLS = ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'AskUserQuestion']

export type OpenResult = { ok: true } | Refusal

/** One row of the model menu: what `setModel` takes, what the menu shows, and what it says under it. */
export interface ModelOption {
  value: string
  label: string
  desc: string
}

/** The answer of an operation on a queued or paused message. */
export type MessageResult = { ok: true } | Refusal

/** The answer of `holdMessage`: until when the hold lasts unless renewed, or why there is none. */
export type HoldResult = { ok: true; until: number } | Refusal

export interface ManagerDeps {
  store: Store
  lock: SessionLock
  owned: Owned
  /** Live details of task sessions, by task id. Sessions of a project or of no task have none. */
  live?: LiveMap
  host?: HostEnv
  /** The data folder: where each account's Claude home is (R-ACC-2). */
  dataDir: string
  /** Runs before a start, with the session's account (T21.05: the sign-in check of an account not checked for an hour). */
  beforeLaunch?: (accountId: string) => Promise<void>
  /** Every item a session shows, new or replaced (same `id`). */
  onItem?: (sessionId: string, item: ChatItem) => void
  /** What the session is doing changed: a turn started or moved on, or ended (`none`). */
  onLive?: (sessionId: string, live: SessionLive) => void
  /** The requests waiting for Juan changed: the whole list now, oldest first. */
  onPrompts?: (sessionId: string, prompts: PendingPrompt[]) => void
  /** A request or a finish worth a toast or a notification: once per request, once per finish (R-CL-24, R-CL-25). */
  publishEvent?: (event: SessionEvent) => void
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
  /** Why the session of an archived project cannot be changed, started or answered for (BUG-093); undefined for any other session. */
  archivedRefusal(sessionId: string): Refusal | undefined
  /** Ends the running turn; the process stays open. False when no turn is running. */
  interrupt(sessionId: string): Promise<boolean>
  /** Ends the inbox, stops the process (its tree after 3 s) and gives the lock back. Pending requests are cancelled; with `reason` each one leaves a `cancelled` item saying why. */
  close(sessionId: string, options?: { reason?: CancelReason }): Promise<void>
  /** Passes Juan's reply to the request Claude is waiting on. */
  answer(sessionId: string, promptId: string, reply: PromptReply): Promise<AnswerResult>
  /** The requests waiting for Juan, oldest first. Memory only: they are gone when the process is. */
  prompts(sessionId: string): PendingPrompt[]
  isOpen(sessionId: string): boolean
  /** The items shown so far by the open session (empty when it is not open), for a view that connects late. */
  items(sessionId: string): ChatItem[]
  /** The items of the running turn only (its `you` item on, queued and paused messages left out); empty when no turn runs. A page that connects mid-turn shows these in place of the transcript's lines of the same turn (T16.19). */
  turnItems(sessionId: string): ChatItem[]
  /** The start time of the last turn that has ended in the open session; 0 when none has, or when it is not open. A running turn is never it. The page shows turns up to it from the transcript only (T16.21). */
  endedTurns(sessionId: string): number
  /** What the open session's turn is doing now; undefined when no turn runs. */
  liveOf(sessionId: string): LiveEntry | undefined
  /** Tells the open process a new permission mode or model (`model: undefined` is the default). Refused with the process's own words; ok when it took it or there is no process. Records nothing. */
  retune(sessionId: string, change: { permissionMode?: ClaudeSession['permissionMode']; model?: string | undefined }): Promise<{ ok: true } | { ok: false; reason: string }>
  /** The models the open process offers (T16.06); none when the session has no process or it cannot say. */
  models(sessionId: string): Promise<ModelOption[]>
  /** The session's paused messages, oldest first, for a view that connects late. */
  paused(sessionId: string): YouItem[]
  /** Paused messages of sessions that still exist, archived projects' included: the helper does not idle out while any is held. */
  heldMessages(): number
  /** Permission, question and plan prompts waiting for Juan in open sessions: the helper does not idle out while any is pending (T20.04). */
  pendingPrompts(): number
  /** Sends one paused message now (opening the process if needed); the other paused messages queue behind it. */
  sendPaused(sessionId: string, messageId: string): Promise<MessageResult>
  /** Sends the oldest paused message now; the rest queue behind it. */
  resume(sessionId: string): Promise<MessageResult>
  /** Replaces the text of a paused or queued message, in place. It is never sent by this. */
  editMessage(sessionId: string, messageId: string, text: string): Promise<MessageResult>
  /** Holds a queued message while Juan edits it: the queue waits at it. Calling it again renews the hold; it lapses after `HOLD_MS` unrenewed. A paused message needs no hold. */
  holdMessage(sessionId: string, messageId: string): Promise<HoldResult>
  /** Ends the hold (Cancel); the queue goes on, delivering the message now when it is next and Claude is idle. */
  releaseHold(sessionId: string, messageId: string): Promise<MessageResult>
  /** Drops a paused or queued message. */
  removeMessage(sessionId: string, messageId: string): Promise<MessageResult>
  /** Drops every paused message of the session (queued ones stay). */
  removeAllPaused(sessionId: string): Promise<{ ok: true; removed: number } | Refusal>
  /** Closes every open session; their queues pause. */
  closeAll(): Promise<void>
  /** The helper was told to stop (T20.03): closes every open session, like `closeAll`, except that an idle one stays idle, and ends every tree the helper owns within 5 s. Writes nothing into the conversations. `force` (Quit and stop Claude, T20.06) kills the trees first and never waits for a process to leave on its own. */
  stopAll(options?: { force?: boolean }): Promise<void>
}

export type YouItem = Extract<ChatItem, { kind: 'you' }>

/** A message of Juan's that Claude has not taken: queued behind a turn or paused. */
interface Held {
  item: YouItem
  text: string
}

type Lift = Extract<ChatItem, { kind: 'pauseLifted' }>['by']

interface Runtime {
  session: ClaudeSession
  query: Query
  inbox: Inbox
  spawner: ClaudeSpawner
  normalizer: Normalizer
  items: ChatItem[]
  turnRunning: boolean
  turnStartedAt: number
  /** The start of the last turn that ended (0 when none has). */
  endedTurn: number
  /** The `you` item that started the running turn, and the ids of what the turn showed since (T16.19). */
  turnYou?: string
  turnIds: Set<string>
  activity?: string
  /** How the last turn ended, until the next one starts. */
  lastResult?: TurnEnd
  /** Juan pressed Stop during the running turn: when it ends interrupted, its task goes to Waiting for you (T18.01). */
  stopRequested?: true
  /** How many requests were pending at the last change: a new one is one more than this. */
  promptCount: number
  /** Messages sent during a turn, delivered one per turn once it ends. */
  waiting: Held[]
  /** How the last turn ended when a queued message followed it and so the task was not settled yet (CR15.06-02). */
  deferred?: TurnEnd
  /** The queued message Juan is editing: the queue waits at it. One per session. */
  hold?: { id: string; timer: NodeJS.Timeout }
  idle?: NodeJS.Timeout
  closing?: Promise<void>
  /** The process ended on its own; nothing about the session changes from the prompts now. */
  dead?: true
}

const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That session is not here any more.' }
const ARCHIVED: Refusal = { ok: false, status: 409, error: 'This project is archived. Unarchive it to continue.' }
const GONE: Refusal = { ok: false, status: 409, error: 'That message was already sent or removed.' }
const TAKEN: Refusal = { ok: false, status: 409, error: 'Claude already has this message.', code: 'taken' }
const OK = { ok: true } as const

export function createChatManager(deps: ManagerDeps): ChatManager {
  const { store, lock, owned, live, onItem, onLive, onPrompts, publishEvent, log = () => {} } = deps
  const host = deps.host ?? hostEnv()
  const now = deps.now ?? Date.now
  const idleMs = deps.idleMs ?? IDLE_CLOSE_MS
  const makeSpawner = deps.createSpawner ?? createClaudeSpawner
  const locate = deps.locate ?? claudeBin
  const queryImpl = deps.queryImpl ?? (() => loadQuery(host.env))
  const runtimes = new Map<string, Runtime>()
  const opening = new Map<string, Promise<OpenResult>>()
  /** Paused messages by session. They outlive the process (its idle close, its death) and are lost with the helper. */
  const heldBy = new Map<string, Held[]>()
  /** Refusals from `start` that stopped before anything was tried: they leave no note on a message. */
  const untried = new WeakSet<Refusal>()
  /** Paused messages a send or resume has taken and is still opening the process for: they count as held until it answers. */
  let sending = 0
  let lifts = 0

  /** A request came or went: the session is waiting while one is pending, and shows the oldest one's line. */
  function promptsChanged(sessionId: string, pending: PendingPrompt[], line: string | undefined) {
    onPrompts?.(sessionId, pending)
    const rt = runtimes.get(sessionId)
    if (!rt || rt.closing || rt.dead) return
    const raised = pending.length > rt.promptCount
    rt.promptCount = pending.length
    if (pending.length) patch(sessionId, { state: 'waiting', question: line, asking: pending[0]!.kind })
    else patch(sessionId, { state: rt.turnRunning ? 'working' : 'idle', question: undefined, asking: undefined })
    if (rt.turnRunning) setLive(rt)
    syncTask(rt, line === undefined ? undefined : { line, raised })
    if (raised) announce(rt, 'question')
  }

  const prompts = createPromptRegistry({
    onChange: promptsChanged,
    onSettled: show,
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

  /**
   * The items the transcript also holds carry the start of their turn, so the page can tell which copy of a finished turn to show: Juan's
   * message once Claude took it, Claude's text, the steps and a stopped turn's result. Held messages carry none until Claude takes them; a
   * normal result is not in the transcript (the page keeps it), so it carries none either.
   */
  function turned(rt: Runtime, item: ChatItem): ChatItem {
    if (rt.turnStartedAt === 0) return item
    const inTranscript = item.kind === 'claude' || item.kind === 'activity' || (item.kind === 'result' && item.interrupted) || (item.kind === 'you' && item.id === rt.turnYou)
    return inTranscript ? ({ ...item, turn: rt.turnStartedAt } as Turned) : item
  }

  function emit(rt: Runtime, shown: ChatItem) {
    const item = turned(rt, shown)
    // A lift is a signal, not a row; a removed message leaves its row out of what a late view is given.
    if (item.kind !== 'pauseLifted') {
      const at = rt.items.findIndex((i) => i.id === item.id)
      if (item.kind === 'removed') {
        if (at >= 0) rt.items.splice(at, 1)
      } else if (at >= 0) rt.items[at] = item
      else rt.items.push(item)
      if (rt.turnRunning && item.kind !== 'you' && item.kind !== 'removed') rt.turnIds.add(item.id)
    }
    onItem?.(rt.session.id, item)
  }

  /** `emit` for a session that may have no process now. */
  function show(sessionId: string, item: ChatItem) {
    const rt = runtimes.get(sessionId)
    if (rt) emit(rt, item)
    else onItem?.(sessionId, item)
  }

  /** Juan's message as Claude takes it: the first item of the turn `deliver` started. */
  function emitYou(rt: Runtime, item: ChatItem) {
    rt.turnYou = item.id
    emit(rt, item)
  }

  function liveEntry(rt: Runtime): LiveEntry {
    const asking = rt.promptCount > 0
    const activity = asking ? 'Waiting for your answer' : rt.activity
    return { state: asking ? 'waiting' : 'working', startedAt: rt.turnStartedAt, lastActivityAt: now(), ...(activity ? { activity } : {}) }
  }

  function setLive(rt: Runtime) {
    const entry = liveEntry(rt)
    onLive?.(rt.session.id, entry)
    const taskId = taskOf(rt)
    if (live && taskId) live.set(taskId, entry)
  }

  function clearLive(rt: Runtime) {
    onLive?.(rt.session.id, { state: 'none' })
    const taskId = taskOf(rt)
    if (taskId) live?.set(taskId, undefined)
  }

  /** Moves the session's task to the lane the session's state means, and tells Juan what that raises. */
  function syncTask(rt: Runtime, pending?: PendingRequest) {
    const taskId = taskOf(rt)
    if (!taskId) return
    const at = now()
    const task = store.get().tasks.find((t) => t.id === taskId)
    const transition = taskTransition(rt.session, rt.turnRunning ? liveEntry(rt) : undefined, pending, rt.lastResult, task, at)
    if (transition) for (const event of writeTransitions(store, [transition], at)) publishEvent?.(event)
  }

  /** Juan's Stop ended the turn: the task goes to Waiting for you, whichever surface pressed it (T18.01, BUG-100). */
  function stopTask(rt: Runtime) {
    const taskId = taskOf(rt)
    if (!taskId) return
    store.apply((draft) => {
      const task = draft.tasks.find((t) => t.id === taskId)
      if (task?.session?.kind !== 'app' || task.session.appSessionId !== rt.session.id) return false
      markTaskStopped(draft, task, 'you', now())
      return true
    })
  }

  /** A session without a task has no card to move: it raises its own events, with its owner (Q-057 A). */
  function announce(rt: Runtime, kind: 'question' | 'finished') {
    const { owner } = rt.session
    if (owner.kind === 'task') return
    if (owner.kind === 'project' && store.get().projects.find((p) => p.id === owner.projectId)?.closedAt !== undefined) return
    const at = now()
    const id = rt.session.id
    publishEvent?.(kind === 'question' ? { kind, sessionId: id, owner, askedAt: at } : { kind, sessionId: id, owner, at })
  }

  /** Starts a turn: the message goes to Claude now. Returns why it could not, with nothing changed. */
  function deliver(rt: Runtime, text: string): string | undefined {
    try {
      if (!rt.inbox.push(userMessage(text))) return "Claude isn't taking messages"
    } catch (error) {
      return error instanceof Error && error.message ? error.message : "Claude isn't taking messages"
    }
    clearTimeout(rt.idle)
    clearStopped(rt)
    rt.turnRunning = true
    // Each turn's start is its key: two turns in the same millisecond must still differ.
    rt.turnStartedAt = Math.max(now(), rt.turnStartedAt + 1)
    rt.turnYou = undefined
    rt.stopRequested = undefined
    rt.turnIds.clear()
    rt.activity = undefined
    rt.lastResult = undefined
    patch(rt.session.id, { state: 'working', lastActivityAt: rt.turnStartedAt, error: undefined, stopped: undefined })
    setLive(rt)
    syncTask(rt)
  }

  /** Juan's message continues a task that an archive, a delete or Stop had stopped: its status is followed again from here. */
  function clearStopped(rt: Runtime) {
    const taskId = taskOf(rt)
    if (!taskId) return
    store.apply((draft) => {
      const linked = draft.tasks.find((t) => t.id === taskId)?.session
      if (linked?.appSessionId !== rt.session.id || !linked.stopped) return false
      delete linked.stopped
      return true
    })
  }

  function dropHold(rt: Runtime) {
    if (rt.hold) clearTimeout(rt.hold.timer)
    rt.hold = undefined
  }

  /** The queue waits at a message Juan is editing: nothing is delivered while it is next. */
  const heldAtHead = (rt: Runtime) => rt.hold !== undefined && rt.waiting[0]?.item.id === rt.hold.id

  /** The messages still queued turn Paused: held here for Juan, never sent by themselves. The first carries `sendError` when given. */
  function pauseQueue(rt: Runtime, sendError?: string) {
    dropHold(rt)
    if (!rt.waiting.length) return
    const held = heldBy.get(rt.session.id) ?? []
    heldBy.set(rt.session.id, held)
    rt.waiting.splice(0).forEach(({ item, text }, i) => {
      const paused: YouItem = { kind: 'you', id: item.id, at: item.at, text, paused: true, ...(i === 0 && sendError ? { sendError } : {}) }
      held.push({ item: paused, text })
      emit(rt, paused)
    })
  }

  /** Juan's own turn started: the paused messages that were not just sent queue again, ahead of anything queued later. */
  function lift(rt: Runtime, others: Held[], by: Lift) {
    if (!others.length) return
    const queued = others.map(({ item, text }): Held => ({ item: { kind: 'you', id: item.id, at: item.at, text, queued: true }, text }))
    rt.waiting.unshift(...queued)
    for (const { item } of queued) emit(rt, item)
    emit(rt, { kind: 'pauseLifted', id: `${rt.session.id}:lift:${++lifts}`, at: now(), count: queued.length, by })
  }

  /** Paused messages go back where they were after a send failed: `failure` is noted on the first, unless nothing was tried. */
  function restore(sessionId: string, messages: Held[], at: number, failure: string | undefined) {
    const held = heldBy.get(sessionId) ?? []
    heldBy.set(sessionId, held)
    held.splice(Math.min(at, held.length), 0, ...messages)
    const first = messages[0]
    if (first && failure !== undefined) {
      first.item = { ...first.item, sendError: failure }
      show(sessionId, first.item)
    }
  }

  /** Messages that turned out to have a turn running when they were to be sent (another tab won): they join the queue at its end. */
  function joinQueue(rt: Runtime, messages: Held[]) {
    for (const { item, text } of messages) {
      const queued: Held = { item: { kind: 'you', id: item.id, at: item.at, text, queued: true }, text }
      rt.waiting.push(queued)
      emit(rt, queued.item)
    }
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
    rt.endedTurn = rt.turnStartedAt
    rt.activity = undefined
    rt.deferred = undefined
    // Stop, an error and a usage limit hold the queue (Juan decides); only a normal end hands Claude the next message.
    const stopped = ended.isError || ended.interrupted
    const waitsAtHold = !stopped && heldAtHead(rt)
    const next = stopped || waitsAtHold ? undefined : rt.waiting.shift()
    patch(rt.session.id, {
      lastActivityAt: now(),
      state: next ? 'working' : ended.isError ? 'failed' : 'idle',
      error: ended.isError ? ended.error : undefined,
      ...(stopped ? {} : { finalText: ended.text }),
    })
    clearLive(rt)
    if (stopped) pauseQueue(rt)
    if (waitsAtHold) {
      // Juan is editing the next message: Claude stays idle and the task is not settled until the hold ends.
      rt.deferred = ended
      return
    }
    if (next) {
      // A queued message starts its turn at once: the task stays in progress and nothing is announced in between.
      rt.deferred = ended
      handOn(rt, next, ended)
      return
    }
    settle(rt, ended)
    armIdle(rt)
  }

  /** Hands `next` to Claude after the turn that `ended`; when that fails the queue pauses with the reason and the turn settles. */
  function handOn(rt: Runtime, next: Held, ended: TurnEnd) {
    const failure = deliver(rt, next.text)
    if (failure === undefined) {
      emitYou(rt, { kind: 'you', id: next.item.id, at: next.item.at, text: next.text })
      return
    }
    rt.waiting.unshift(next)
    pauseQueue(rt, failure)
    patch(rt.session.id, { state: 'idle' })
    rt.deferred = undefined
    settle(rt, ended)
    armIdle(rt)
  }

  /** The queue was waiting at a hold that ended or moved: it goes on with the next message, or settles the turn when none is left. */
  function goOn(rt: Runtime) {
    const ended = rt.deferred
    if (!ended || rt.turnRunning || rt.closing || rt.dead || heldAtHead(rt)) return
    const next = rt.waiting.shift()
    if (!next) {
      rt.deferred = undefined
      settle(rt, ended)
      armIdle(rt)
      return
    }
    patch(rt.session.id, { state: 'working' })
    handOn(rt, next, ended)
  }

  /** A turn ended with nothing queued behind it: the task moves, and a session without a task announces it. */
  function settle(rt: Runtime, ended: TurnEnd) {
    rt.lastResult = ended
    if (ended.interrupted && rt.stopRequested) stopTask(rt)
    else syncTask(rt)
    if (ended.isError || ended.interrupted) return
    announce(rt, asksSomething(ended.text.trim(), false) ? 'question' : 'finished')
  }

  async function read(rt: Runtime) {
    try {
      for await (const message of rt.query) {
        if (rt.closing) return
        const step = rt.normalizer.handle(message)
        for (const item of step.items) emit(rt, item)
        if (step.activity !== undefined && (step.activity ?? undefined) !== rt.activity) {
          rt.activity = step.activity ?? undefined
          if (rt.turnRunning) {
            setLive(rt)
            // Claude starting something is activity that releases Juan's move; a tool ending (and a turn ending with it) is not.
            if (rt.activity !== undefined) syncTask(rt)
          }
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
    const busy = rt.turnRunning || rt.promptCount > 0
    rt.dead = true
    if (rt.turnRunning) rt.endedTurn = rt.turnStartedAt
    rt.turnRunning = false
    prompts.cancelAll(rt.session.id)
    patch(rt.session.id, { state: 'failed', error: reason, question: undefined, asking: undefined, lastActivityAt: now() })
    pauseQueue(rt)
    try {
      rt.query.close()
    } catch {
      // Already closed.
    }
    void rt.spawner.stop().catch(() => false)
    release(rt)
    // A process that died with nothing running has nothing to tell Juan about; one that died mid-turn or mid-request does.
    if (busy) {
      rt.lastResult = { isError: true, interrupted: false, text: '', error: reason }
      syncTask(rt)
    }
  }

  function release(rt: Runtime) {
    clearTimeout(rt.idle)
    dropHold(rt)
    rt.inbox.end()
    owned.release(rt.session.id)
    lock.release(rt.session.claudeSessionId, 'chat')
    clearLive(rt)
    if (runtimes.get(rt.session.id) === rt) runtimes.delete(rt.session.id)
  }

  /** Command Center closes the process (`app`: Stop helper, archive, delete, quit) or its idle time ran out. Juan's Stop is `interrupt`, which keeps its result item ("Stopped by you"), so a close never emits one (BUG-108). */
  function closeRuntime(rt: Runtime, why: 'app' | 'idle', reason?: CancelReason, force = false): Promise<void> {
    rt.closing ??= (async () => {
      clearTimeout(rt.idle)
      pauseQueue(rt)
      for (const prompt of prompts.cancelAll(rt.session.id)) {
        if (reason) emit(rt, { kind: 'cancelled', id: prompt.promptId, at: now(), promptKind: prompt.kind, reason, line: prompt.line })
      }
      rt.inbox.end()
      // Forced: the tree was already killed, so the stdin close and the grace period are skipped.
      if (!force) await rt.spawner.stop().catch(() => false)
      try {
        rt.query.close()
      } catch {
        // Already closed.
      }
      release(rt)
      patch(rt.session.id, { state: why === 'idle' ? 'idle' : 'stopped', question: undefined, asking: undefined })
    })()
    return rt.closing
  }

  /** The project a session belongs to: its own, or its task's. General conversations have none. */
  function projectOf(session: ClaudeSession) {
    const data = store.get()
    const owner = session.owner
    const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? data.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
    return data.projects.find((p) => p.id === projectId)
  }

  /** The name a refusal uses for the session's folder: its project's, else the session's own title. */
  const projectName = (session: ClaudeSession) => projectOf(session)?.name ?? session.title

  /** Why an operation on the session's messages cannot run: the session is gone, or its project is archived (Unarchive brings it back). */
  function refusalFor(sessionId: string): Refusal | undefined {
    const session = store.get().sessions.find((s) => s.id === sessionId)
    if (!session) return NOT_HERE
    return inArchivedProject(store.get(), session) ? ARCHIVED : undefined
  }

  /** The refusal for a session of an archived project (BUG-093); undefined for any other, a missing one included (each route answers that its own way). */
  function archivedRefusal(sessionId: string): Refusal | undefined {
    const refusal = refusalFor(sessionId)
    return refusal === ARCHIVED ? refusal : undefined
  }

  /** Ids restart with each process; a new one starts above the paused messages' so no row is replaced by another. */
  const idsAfter = (sessionId: string) => Math.max(0, ...(heldBy.get(sessionId) ?? []).map(({ item }) => Number(item.id.split(':').pop()) || 0))

  function optionsFor(session: ClaudeSession, cwd: string, exe: string, spawner: ClaudeSpawner, resume: boolean, account: (env: NodeJS.ProcessEnv) => NodeJS.ProcessEnv): Options {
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
      env: account(claudeEnv(host.env, host.platform)),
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
    if (!folder.ok) {
      const refusal = refused(MISSING_REASON[folder.reason](projectName(session)))
      untried.add(refusal)
      return refusal
    }
    await deps.beforeLaunch?.(session.accountId)
    const account = sessionAccount({ store, dataDir: deps.dataDir, host, log }, session)
    if (!account.ok) {
      untried.add(account.refusal)
      return account.refusal
    }
    const bin = locate(host)
    if (!bin.found) return refused("Claude Code isn't installed on this machine")
    const taken = lock.acquire(session.claudeSessionId, 'chat')
    if (!taken.ok) return { ok: false, status: 409, error: taken.reason, reason: taken.reason }

    const spawner = makeSpawner({ exe: bin.path, host })
    let query: Query | undefined
    try {
      const transcript = await findTranscript(session.claudeSessionId, account.home)
      const inbox = createInbox()
      query = (await queryImpl())({ prompt: inbox, options: optionsFor(session, folder.path, bin.path, spawner, transcript !== undefined, account.env) })
      const rt: Runtime = { session, query, inbox, spawner, normalizer: createNormalizer({ sessionId, now, after: idsAfter(sessionId) }), items: [], turnRunning: false, turnStartedAt: 0, endedTurn: 0, turnIds: new Set(), promptCount: 0, waiting: [] }
      runtimes.set(sessionId, rt)
      patch(sessionId, { view: 'chat', state: 'idle' })
      if (spawner.pid !== undefined) await owned.register(sessionId, spawner.pid)
      void read(rt)
      armIdle(rt)
      return { ok: true }
    } catch (error) {
      // Nothing may keep the transcript once the lock is free (CR15.04-01).
      runtimes.delete(sessionId)
      try {
        query?.close()
      } catch {
        // Already closed.
      }
      await spawner.stop().catch(() => false)
      owned.release(sessionId)
      lock.release(session.claudeSessionId, 'chat')
      log(`Could not start Claude for session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
      return refused("Claude couldn't be started")
    }
  }

  async function open(sessionId: string): Promise<OpenResult> {
    const archived = archivedRefusal(sessionId)
    if (archived) return archived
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

  /** Empties and returns the session's paused list (the caller owns the messages from here, before any await). */
  function takePaused(sessionId: string): Held[] {
    const held = heldBy.get(sessionId) ?? []
    heldBy.delete(sessionId)
    return held
  }

  type Attempt = { ok: true; rt: Runtime; started: boolean } | { ok: false; refusal: Refusal }

  /**
   * Opens the session if needed and starts a turn with `message`. `started` is false when a turn was running by the
   * time the process was open (another tab got there first): nothing was sent. On failure nothing changed.
   */
  async function startWith(sessionId: string, message: Held): Promise<Attempt> {
    for (;;) {
      const opened = await open(sessionId)
      if (!opened.ok) return { ok: false, refusal: opened }
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing) continue
      if (rt.turnRunning || rt.waiting.length) return { ok: true, rt, started: false }
      const failure = deliver(rt, message.text)
      if (failure !== undefined) return { ok: false, refusal: { ok: false, status: 422, error: failure, reason: failure } }
      emitYou(rt, { kind: 'you', id: message.item.id, at: message.item.at, text: message.text })
      return { ok: true, rt, started: true }
    }
  }

  return {
    open,

    archivedRefusal,

    async send(sessionId, text) {
      if (typeof text !== 'string' || !text.trim()) return { ok: false, status: 400, error: 'Write a message first.' }
      const archived = archivedRefusal(sessionId)
      if (archived) return archived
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
          return OK
        }
        const failure = deliver(rt, text)
        if (failure !== undefined) return { ok: false, status: 422, error: failure, reason: failure }
        emitYou(rt, rt.normalizer.you(text))
        // Juan's own turn started: whatever was paused queues again behind it (Q-070 A).
        const others = takePaused(sessionId)
        lift(rt, others, 'message')
        return OK
      }
    },

    async interrupt(sessionId) {
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing || !rt.turnRunning) return false
      rt.stopRequested = true
      await rt.query.interrupt().catch(() => undefined)
      return true
    },

    async close(sessionId, options) {
      await opening.get(sessionId)?.catch(() => undefined)
      const rt = runtimes.get(sessionId)
      if (rt) await closeRuntime(rt, 'app', options?.reason)
    },

    async sendPaused(sessionId, messageId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const held = heldBy.get(sessionId) ?? []
      const at = held.findIndex(({ item }) => item.id === messageId)
      // A lift that another tab started already queued it: it stays where it is.
      if (at < 0) return runtimes.get(sessionId)?.waiting.some(({ item }) => item.id === messageId) ? OK : GONE
      const [message] = held.splice(at, 1) as [Held]
      sending += 1
      const attempt = await startWith(sessionId, message).finally(() => void (sending -= 1))
      if (!attempt.ok) {
        restore(sessionId, [message], at, untried.has(attempt.refusal) ? undefined : (attempt.refusal.reason ?? attempt.refusal.error))
        return attempt.refusal
      }
      if (attempt.started) lift(attempt.rt, takePaused(sessionId), 'send-one')
      else joinQueue(attempt.rt, [message])
      return OK
    },

    async resume(sessionId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const batch = takePaused(sessionId)
      const [first, ...rest] = batch
      if (!first) return OK
      sending += batch.length
      const attempt = await startWith(sessionId, first).finally(() => void (sending -= batch.length))
      if (!attempt.ok) {
        restore(sessionId, batch, 0, untried.has(attempt.refusal) ? undefined : (attempt.refusal.reason ?? attempt.refusal.error))
        return attempt.refusal
      }
      if (attempt.started) lift(attempt.rt, rest, 'resume')
      else joinQueue(attempt.rt, batch)
      return OK
    },

    async editMessage(sessionId, messageId, text) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      if (typeof text !== 'string' || !text.trim()) return { ok: false, status: 400, error: 'Write a message first.' }
      const message = heldBy.get(sessionId)?.find(({ item }) => item.id === messageId) ?? runtimes.get(sessionId)?.waiting.find(({ item }) => item.id === messageId)
      if (!message) return GONE
      const { id, at, paused } = message.item
      message.item = { kind: 'you', id, at, text, ...(paused ? { paused: true as const } : { queued: true as const }) }
      message.text = text
      show(sessionId, message.item)
      // Save: the edit box closes and the queue goes on from this message, with the new text.
      const rt = runtimes.get(sessionId)
      if (rt?.hold?.id === messageId) {
        dropHold(rt)
        goOn(rt)
      }
      return OK
    },

    async holdMessage(sessionId, messageId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const rt = runtimes.get(sessionId)
      if (!rt?.waiting.some(({ item }) => item.id === messageId)) {
        if (heldBy.get(sessionId)?.some(({ item }) => item.id === messageId)) return { ok: true, until: now() + HOLD_MS }
        // Claude has it when its row is still shown, no longer queued or paused.
        return rt?.items.some((item) => item.kind === 'you' && item.id === messageId && !item.queued && !item.paused) ? TAKEN : GONE
      }
      const moved = rt.hold !== undefined && rt.hold.id !== messageId
      dropHold(rt)
      const timer = setTimeout(() => {
        if (rt.hold?.timer !== timer) return
        dropHold(rt)
        goOn(rt)
      }, HOLD_MS)
      timer.unref?.()
      rt.hold = { id: messageId, timer }
      // The hold left the message the queue may have been waiting at.
      if (moved) goOn(rt)
      return { ok: true, until: now() + HOLD_MS }
    },

    async releaseHold(sessionId, messageId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const rt = runtimes.get(sessionId)
      if (rt?.hold?.id === messageId) {
        dropHold(rt)
        goOn(rt)
      }
      return OK
    },

    async removeMessage(sessionId, messageId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const lists = [heldBy.get(sessionId), runtimes.get(sessionId)?.waiting]
      const list = lists.find((l) => l?.some(({ item }) => item.id === messageId))
      if (!list) return GONE
      list.splice(list.findIndex(({ item }) => item.id === messageId), 1)
      show(sessionId, { kind: 'removed', id: messageId, at: now() })
      const rt = runtimes.get(sessionId)
      if (rt?.hold?.id === messageId) {
        dropHold(rt)
        goOn(rt)
      }
      return OK
    },

    async removeAllPaused(sessionId) {
      const refusal = refusalFor(sessionId)
      if (refusal) return refusal
      const removed = takePaused(sessionId)
      for (const { item } of removed) show(sessionId, { kind: 'removed', id: item.id, at: now() })
      return { ok: true, removed: removed.length }
    },

    liveOf(sessionId) {
      const rt = runtimes.get(sessionId)
      return rt?.turnRunning ? liveEntry(rt) : undefined
    },

    async retune(sessionId, change) {
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing || rt.dead) return OK
      try {
        if (change.permissionMode !== undefined) await rt.query.setPermissionMode(change.permissionMode)
        if ('model' in change) await rt.query.setModel(change.model)
        return OK
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        log(`Claude did not take a change for session ${sessionId}: ${reason}`)
        return { ok: false, reason }
      }
    },

    async models(sessionId) {
      const rt = runtimes.get(sessionId)
      if (!rt || rt.closing || rt.dead) return []
      try {
        return (await rt.query.supportedModels()).map((m) => ({ value: m.value, label: m.displayName, desc: m.description }))
      } catch {
        return []
      }
    },

    async closeAll() {
      await Promise.all([...runtimes.values()].map((rt) => closeRuntime(rt, 'app')))
    },

    async stopAll({ force = false } = {}) {
      const idle = new Set(store.get().sessions.filter((s) => s.state === 'idle').map((s) => s.id))
      if (force) await owned.stopAll('helper-stop')
      await Promise.all([...runtimes.values()].map((rt) => closeRuntime(rt, idle.has(rt.session.id) ? 'idle' : 'app', undefined, force)))
      await owned.stopAll('helper-stop')
    },

    answer: (sessionId, promptId, reply) => prompts.answer(sessionId, promptId, reply),
    prompts: (sessionId) => prompts.pending(sessionId),
    isOpen: (sessionId) => runtimes.has(sessionId),
    items: (sessionId) => [...(runtimes.get(sessionId)?.items ?? [])],
    endedTurns(sessionId) {
      return runtimes.get(sessionId)?.endedTurn ?? 0
    },

    turnItems(sessionId) {
      const rt = runtimes.get(sessionId)
      return rt?.turnRunning ? rt.items.filter((item) => item.id === rt.turnYou || rt.turnIds.has(item.id)) : []
    },
    paused: (sessionId) => (heldBy.get(sessionId) ?? []).map(({ item }) => item),

    pendingPrompts() {
      let count = 0
      for (const sessionId of runtimes.keys()) count += prompts.pending(sessionId).length
      return count
    },

    heldMessages() {
      const known = new Set(store.get().sessions.map((s) => s.id))
      let count = 0
      for (const [sessionId, held] of heldBy) {
        if (known.has(sessionId) && held.length) count += held.length
        else heldBy.delete(sessionId)
      }
      return count + sending
    },
  }
}
