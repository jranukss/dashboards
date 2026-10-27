/**
 * Conversations about general tasks (R-CL-41, R-TASK-7, ADR-006). Each message is one `claude -p` call
 * with read-only tools plus the web, in the app's own `conversations` folder: `--session-id` for the
 * first, `--resume` for the rest. The conversation is saved on the task and rebuilt from the
 * transcript, so turns Juan takes in a terminal show up too. A conversation never changes the
 * task's status (Q-022).
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import type { LiveMessage, Replied } from '../../shared/live.ts'
import type { TaskChat } from '../../shared/model.ts'
import { logServer } from '../host/log.ts'
import type { Store } from '../store/store.ts'
import { printJson } from './cli.ts'
import type { ClaudeContext } from './cli.ts'
import { createLiveMap } from './live.ts'
import type { LiveMap } from './live.ts'
import { findTranscript, readConversation } from './transcript.ts'

/** The longest message accepted. */
export const MAX_MESSAGE_CHARS = 20_000
/** How long one reply may take: it can search the web and read files. */
export const REPLY_TIMEOUT_MS = 180_000
export const NOT_GENERAL = 'Only general tasks can start a conversation with Claude here.'
export const TRANSCRIPT_GONE = "Can't continue this conversation: its transcript is gone."

export type Message = TaskChat['messages'][number]

export type SendResult = { ok: true } | { ok: false; reason: 'unknown-task' | 'bad-text' | 'not-general' | 'replying' | 'transcript-missing'; message: string }

export interface Conversation {
  messages: Message[]
  /** The conversation had started, and its transcript is gone. */
  transcriptMissing: boolean
}

export interface ConversationsOptions {
  store: Store
  /** Claude CLI's home, where `projects/` holds the transcripts. */
  home: string
  /** The folder `claude` runs in; it is created when missing. */
  cwd: string
  /** Where `claude` is and where the cost log goes, asked at each call. */
  claude: () => ClaudeContext
  publishLive: (message: LiveMessage) => void
  publishReplied: (message: Replied) => void
  now?: () => number
  timeoutMs?: number
}

export interface Conversations {
  /** Saves the message and starts the call; the reply arrives later as a `replied` message. */
  send(taskId: string, text: string): Promise<SendResult>
  /** The saved messages with whatever the transcript has that they do not; undefined for an unknown task. */
  rebuild(taskId: string): Promise<Conversation | undefined>
  /** Live details while a reply is being written. */
  live: LiveMap
}

const refuse = (reason: Exclude<SendResult, { ok: true }>['reason'], message: string): SendResult => ({ ok: false, reason, message })

/** A user turn the transcript holds twice in a row, with no answer between, was sent again after a failed attempt that reached Claude. */
function withoutRepeatedAttempts(said: readonly Message[], saved: readonly Message[]): Message[] {
  return said.filter((s, i) => {
    const before = said[i - 1]
    return !(s.from === 'you' && before?.from === 'you' && before.text === s.text && saved.some((m) => m.from === 'you' && m.text.trim() === s.text))
  })
}

/**
 * The saved messages plus the transcript's messages they do not have, in the order they were said.
 * A saved message marked failed that the transcript holds, with turns after it, was received after all (BUG-030).
 */
function merge(saved: readonly Message[], said: readonly Message[]): Message[] {
  const heard = withoutRepeatedAttempts(said, saved)
  const unmatched = [...heard]
  const kept = saved.map((m) => {
    const i = unmatched.findIndex((s) => s.from === m.from && s.text === m.text.trim())
    if (i < 0) return m
    const at = heard.indexOf(unmatched[i]!)
    unmatched.splice(i, 1)
    if (!m.failed || at === heard.length - 1) return m
    const { failed: _failed, ...received } = m
    return received
  })
  // A stable sort keeps a saved message before a transcript message with the same time.
  return [...kept, ...unmatched].sort((a, b) => a.at - b.at)
}

/** Claude answered at least once, so the conversation has a transcript to continue. */
const started = (chat: TaskChat | undefined) => !!chat?.messages.some((m) => m.from === 'claude')

export function createConversations({ store, home, cwd, claude, publishLive, publishReplied, now = Date.now, timeoutMs = REPLY_TIMEOUT_MS }: ConversationsOptions): Conversations {
  const live = createLiveMap(publishLive)
  /** Tasks with a call in progress. */
  const replying = new Set<string>()

  const chatOf = (taskId: string) => store.get().tasks.find((t) => t.id === taskId)?.chat

  /** Saves Claude's reply after the message sent, or marks that message failed. */
  function settle(taskId: string, text: string, reply: string | undefined) {
    store.apply((draft) => {
      const chat = draft.tasks.find((t) => t.id === taskId)?.chat
      if (!chat) return
      if (reply !== undefined) chat.messages.push({ from: 'claude', text: reply, at: now() })
      else {
        const sent = chat.messages.findLast((m) => m.from === 'you' && m.text === text)
        if (sent) sent.failed = true
      }
    })
  }

  async function ask(taskId: string, text: string, args: string[]) {
    live.set(taskId, { state: 'working', startedAt: now(), lastActivityAt: now(), replying: true })
    let reply: string | undefined
    try {
      await fs.mkdir(cwd, { recursive: true })
      const answer = await printJson({ preset: 'chat', prompt: text, args, cwd, timeoutMs, kind: 'conversation' }, claude())
      reply = answer.text.trim() || undefined
    } catch {
      reply = undefined
    }
    try {
      settle(taskId, text, reply)
    } finally {
      replying.delete(taskId)
      live.set(taskId, undefined)
    }
    if (reply !== undefined) publishReplied({ taskId, at: now() })
  }

  return {
    live,

    async send(taskId, text) {
      if (typeof text !== 'string' || !text.trim() || text.length > MAX_MESSAGE_CHARS) return refuse('bad-text', `Write a message of up to ${MAX_MESSAGE_CHARS} characters.`)
      const task = store.get().tasks.find((t) => t.id === taskId)
      if (!task) return refuse('unknown-task', 'That task is not here any more.')
      // A task moved into a project keeps the conversation it has (TQ-004); a new one starts on a general task only.
      if (task.projectId && !task.chat) return refuse('not-general', NOT_GENERAL)
      // Taken before anything is awaited, so two sends cannot both start.
      if (replying.has(taskId)) return refuse('replying', 'Claude is still replying.')
      replying.add(taskId)
      try {
        // A transcript that exists is resumed. One that is gone after Claude answered cannot be continued.
        const transcript = task.chat ? await findTranscript(task.chat.sessionId, home) : undefined
        if (started(task.chat) && !transcript) {
          replying.delete(taskId)
          return refuse('transcript-missing', TRANSCRIPT_GONE)
        }
        const sessionId = task.chat?.sessionId ?? randomUUID()
        const at = now()
        store.apply((draft) => {
          const t = draft.tasks.find((x) => x.id === taskId)
          if (!t) return
          const chat = (t.chat ??= { sessionId, startedAt: at, messages: [] })
          const last = chat.messages.at(-1)
          // Trying again with the same words takes the failed message back instead of repeating it.
          if (last?.from === 'you' && last.failed && last.text === text) delete last.failed
          else chat.messages.push({ from: 'you', text, at })
          t.updatedAt = at
        })
        void ask(taskId, text, [transcript ? '--resume' : '--session-id', sessionId]).catch((e: unknown) =>
          logServer(claude().dataDir, 'conversation', `conversation reply not saved: ${taskId}: ${e instanceof Error ? e.message : String(e)}`),
        )
        return { ok: true }
      } catch (e) {
        replying.delete(taskId)
        throw e
      }
    },

    async rebuild(taskId) {
      if (!store.get().tasks.some((t) => t.id === taskId)) return undefined
      const chat = chatOf(taskId)
      if (!chat) return { messages: [], transcriptMissing: false }
      const file = await findTranscript(chat.sessionId, home)
      if (!file) return { messages: chat.messages, transcriptMissing: started(chat) }
      const said = await readConversation(file)
      // Saved messages are read again after the file, so a reply saved meanwhile is not shown twice.
      return { messages: merge(chatOf(taskId)?.messages ?? chat.messages, said), transcriptMissing: false }
    },
  }
}
