/**
 * The chat session routes (T15.07, ADR-013, v2 architecture §2): make a session for a task, a project or nothing, read its record, send,
 * interrupt, answer a request, change mode, model or title, close, delete (with Undo) and restore, read the earlier turns, read what is going on now,
 * and switch between chat and terminal, and act on queued and paused messages. What a session shows streams as `chat` events (`server/http/sse.ts`); these
 * routes answer once the manager has done what was asked. Every route passes the localhost guard in the router.
 */
import fs from 'node:fs/promises'
import type { ChatItem } from '../../shared/chat.ts'
import { TITLE_MAX } from '../../shared/commands.ts'
import type { SessionFields } from '../../shared/commands.ts'
import type { ClaudeSession } from '../../shared/model.ts'
import { PROMPT_LIMIT } from '../../shared/prompt.ts'
import { isRunning, sessionsByOwner } from '../../shared/sessions.ts'
import { sessionTitle } from '../../shared/sessionTitle.ts'
import { findTranscript } from '../claude/transcript.ts'
import { readHistory } from '../claude/sdk/history.ts'
import type { ChatManager, HoldResult, MessageResult } from '../claude/sdk/manager.ts'
import { MISSING_REASON, startable } from '../claude/start.ts'
import type { Refusal } from '../claude/start.ts'
import { markStopped } from '../claude/sessions/ownerStop.ts'
import type { Switcher } from '../claude/sessions/switch.ts'
import { applySwitchMarks } from '../claude/sessions/switchMarks.ts'
import { resolveFolder } from '../host/folders.ts'
import type { Route, RouteContext } from '../http/router.ts'
import { send } from '../http/router.ts'
import { Conflict, Refused } from '../store/commands/errors.ts'
import { NO_HOOKS, runCommand } from '../store/commands/index.ts'
import { createSession, patchSession } from '../store/commands/sessions.ts'
import type { Store } from '../store/store.ts'

/** The longest message or first prompt a route takes. */
export const TEXT_MAX = 20_000
/** A task session's first prompt is its title, a blank line and its details, so a 20,000-character description fits (T16.04 AC 12). */
export const TASK_PROMPT_MAX = TITLE_MAX + 2 + TEXT_MAX

const NOT_HERE = { error: 'That session is not here any more.' }
const OWNERS = ['task', 'project', 'general']
const PATCHABLE = ['permissionMode', 'model', 'title'] as const
const CANT_DELETE_TASK_SESSION = 'Delete the task to delete its session.'
const HAS_CONVERSATION = 'This task already has a Claude conversation.'

/** A general task's conversation was made by another request while this one waited: the task keeps one (BUG-119). */
class HasConversation extends Error {
  sessionId: string
  constructor(sessionId: string) {
    super(HAS_CONVERSATION)
    this.sessionId = sessionId
  }
}

export interface SessionRoutesDeps {
  store: Promise<Store>
  manager: Promise<ChatManager>
  /** Moves a session between the chat and the terminal (T17.04). */
  switcher: Promise<Switcher>
  /** The Claude homes the transcripts are in: System default's and each account's (T21.04). */
  homes: () => readonly string[]
  /** The folder general conversations run in (`<data>/conversations`). */
  conversations: string
  /** The event stream connection a request came from (its `x-cc-conn` header), when that stream is still open: a delete it makes is finalized when the stream closes. */
  connectionOf?: (header: string | string[] | undefined) => Promise<string | undefined>
}

type Body = Record<string, unknown>
const objectOf = (body: unknown): Body => (typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Body) : {})
const refusal = (res: Parameters<typeof send>[0], r: Refusal) => send(res, r.status, { error: r.error, ...(r.reason !== undefined && { reason: r.reason }), ...(r.code !== undefined && { code: r.code }), ...(r.accountId !== undefined && { accountId: r.accountId }) })
const answer = (res: Parameters<typeof send>[0], r: MessageResult) => (r.ok ? send(res, 200, { ok: true }) : refusal(res, r))

/**
 * A turn Command Center stopped (archive, delete, helper stop): the CLI's interrupt marker after the last `you` item is not "Stopped by you",
 * so it is not drawn; the record's reason row stands for it (BUG-108).
 */
function withoutAppStop(items: ChatItem[]): ChatItem[] {
  const lastYou = items.findLastIndex((item) => item.kind === 'you')
  return items.filter((item, i) => i < lastYou || !(item.kind === 'result' && item.interrupted))
}

/** The page's earlier items: the queued and paused `you` items of the live items and the paused list together, once each, oldest first. */
function heldItems(shown: ChatItem[], paused: ChatItem[]): ChatItem[] {
  const byId = new Map<string, ChatItem>()
  for (const item of [...shown, ...paused]) if (item.kind === 'you' && (item.queued || item.paused)) byId.set(item.id, item)
  return [...byId.values()].sort((a, b) => a.at - b.at)
}

export function sessionRoutes({ store, manager, switcher, homes, conversations, connectionOf }: SessionRoutesDeps): Route[] {
  const find = async (id: string | undefined) => (await store).get().sessions.find((s) => s.id === id)

  /** Makes the record (and, for a task, its link) in one change; a refused input changes nothing. */
  async function create(res: Parameters<typeof send>[0], body: Body) {
    const data = await store
    const { owner, prompt } = body
    if (typeof owner !== 'object' || owner === null || !OWNERS.includes((owner as Body).kind as string)) return send(res, 400, { error: 'A session belongs to a task, a project or nothing.' })
    const who = owner as Body
    const first = who.kind === 'task' ? TASK_PROMPT_MAX : TEXT_MAX
    if (prompt !== undefined && (typeof prompt !== 'string' || !prompt.trim() || prompt.length > first)) return send(res, 400, { error: `The first message must be text of up to ${first} characters.` })

    let folder: string
    let name = 'Conversations'
    let title = 'New conversation'
    let taskId: string | undefined
    let linked = ''
    // A general task's conversation is read-only, like a free-standing one, and is not linked from the task: it never moves the task (T18.02, Q-022).
    let readOnly = who.kind === 'general'
    const general = who.kind === 'task' ? data.get().tasks.find((t) => t.id === who.taskId && t.projectId === undefined) : undefined
    if (general) {
      const existing = sessionsByOwner(data.get().sessions, { kind: 'task', taskId: general.id })[0]
      if (existing) return send(res, 409, { error: HAS_CONVERSATION, sessionId: existing.id })
      readOnly = true
      folder = conversations
      title = general.title
      await fs.mkdir(folder, { recursive: true })
    } else if (who.kind === 'task') {
      if (typeof who.taskId !== 'string') return send(res, 400, { error: 'A task session needs the task.' })
      const ready = startable(data, who.taskId, prompt)
      if (!ready.ok) return refusal(res, ready)
      const task = data.get().tasks.find((t) => t.id === who.taskId)!
      taskId = task.id
      folder = ready.project.folder
      name = ready.project.name
      title = task.title
      linked = ready.prompt.slice(0, PROMPT_LIMIT)
    } else if (who.kind === 'project') {
      const project = data.get().projects.find((p) => p.id === who.projectId)
      if (!project) return send(res, 404, { error: 'That project is not here any more.' })
      folder = project.folder
      name = project.name
      title = 'New session'
    } else {
      folder = conversations
      await fs.mkdir(folder, { recursive: true })
    }
    const resolved = await resolveFolder(folder)
    if (!resolved.ok) {
      const reason = MISSING_REASON[resolved.reason](name)
      return send(res, 400, { error: `Couldn't start Claude: ${reason}`, reason })
    }

    // A project session or conversation is named by its first message (sessions.md rule 29); a task's keeps the task's title.
    const fromMessage = who.kind !== 'task' && typeof prompt === 'string' ? sessionTitle(prompt) : undefined
    const now = Date.now()
    let id: string
    try {
      id = data.apply((draft) => {
        // Checked again here: the first check ran before the awaits above, and this write is what adds the session (BUG-119).
        const raced = general && sessionsByOwner(draft.sessions, { kind: 'task', taskId: general.id })[0]
        if (raced) throw new HasConversation(raced.id)
        const payload = { owner, cwd: resolved.path, title: body.title ?? fromMessage ?? title, view: body.view, permissionMode: body.permissionMode, model: body.model, ...(readOnly && { readOnly }) }
        createSession(draft, payload, {}, now)
        const created = draft.sessions.at(-1)!
        const task = taskId === undefined ? undefined : draft.tasks.find((t) => t.id === taskId)
        if (task) task.session = { kind: 'app', folder: resolved.path, prompt: linked, startedAt: now, appSessionId: created.id }
        return created.id
      })
    } catch (error) {
      if (error instanceof HasConversation) return send(res, 409, { error: HAS_CONVERSATION, sessionId: error.sessionId })
      if (error instanceof Refused) return send(res, 400, { error: error.message })
      throw error
    }

    if (typeof prompt === 'string') {
      const sent = await (await manager).send(id, prompt)
      if (!sent.ok) {
        // A session that never got its first message would block the task's next try.
        data.apply((draft) => {
          draft.sessions = draft.sessions.filter((s) => s.id !== id)
          const task = draft.tasks.find((t) => t.id === taskId)
          if (task?.session?.kind === 'app' && task.session.appSessionId === id) delete task.session
        })
        return refusal(res, sent)
      }
    }
    return send(res, 201, { sessionId: id, session: await find(id) })
  }

  /** Saves the fields and tells the open process the mode or model; the record goes back when the process refuses. */
  async function patch(res: Parameters<typeof send>[0], record: ClaudeSession, body: Body) {
    const data = await store
    // `expectTitle` is the title the rename started from: only a title changed meanwhile is a conflict (R-DATA-3), not the session's other fields.
    const { expectTitle, ...fields } = body
    const keys = Object.keys(fields)
    if (!keys.length || keys.some((k) => !(PATCHABLE as readonly string[]).includes(k))) return send(res, 400, { error: 'Change the title, the permission mode or the model.' })
    if (expectTitle !== undefined && (typeof expectTitle !== 'string' || !keys.includes('title'))) return send(res, 400, { error: 'expectTitle goes with a new title.' })
    const set = fields as Partial<SessionFields>
    const expected = Object.fromEntries(keys.map((k) => [k, k === 'title' && expectTitle !== undefined ? expectTitle : record[k as keyof SessionFields]]))
    try {
      data.apply((draft) => void patchSession(draft, { id: record.id, set }, expected, Date.now()))
    } catch (error) {
      if (error instanceof Refused) return send(res, 400, { error: error.message })
      if (error instanceof Conflict) return send(res, 409, { error: 'The session changed in another window. Try again.' })
      throw error
    }
    const saved = (await find(record.id))!
    const change = { ...(keys.includes('permissionMode') && { permissionMode: saved.permissionMode }), ...(keys.includes('model') && { model: saved.model }) }
    const retuned = Object.keys(change).length ? await (await manager).retune(record.id, change) : undefined
    if (retuned && !retuned.ok) {
      const before = Object.fromEntries(Object.keys(change).map((k) => [k, record[k as keyof SessionFields] ?? null]))
      data.apply((draft) => void patchSession(draft, { id: record.id, set: before }, Object.fromEntries(Object.keys(before).map((k) => [k, saved[k as keyof SessionFields]])), Date.now()))
      return send(res, 422, { error: "Claude didn't take that change.", reason: retuned.reason })
    }
    return send(res, 200, { session: await find(record.id) })
  }

  /** Stops the session if it runs, then moves it to a pending delete that Undo restores. The transcript under Claude's home is never touched (R-DATA-2). */
  async function remove(req: RouteContext['req'], res: Parameters<typeof send>[0], record: ClaudeSession) {
    const data = await store
    if (record.owner.kind === 'task') return send(res, 400, { error: CANT_DELETE_TASK_SESSION })
    // An archived project is read-only (sessions.md rule 22, BUG-113): nothing is stopped or removed.
    const { owner } = record
    const archived = owner.kind === 'project' && data.get().projects.find((p) => p.id === owner.projectId)?.closedAt !== undefined
    if (archived) return send(res, 409, { error: 'This project is archived. Unarchive it to delete its sessions.' })
    if (isRunning(record)) {
      try {
        await (await manager).close(record.id)
      } catch (error) {
        return send(res, 500, { error: `Couldn't stop Claude: ${error instanceof Error && error.message ? error.message : 'unknown error'}` })
      }
      // Recorded before the record leaves, so Undo brings it back as stopped by Juan.
      markStopped(data, [record.id], 'you')
    }
    const current = await find(record.id)
    if (!current) return send(res, 404, NOT_HERE)
    const connId = await connectionOf?.(req.headers['x-cc-conn'])
    const outcome = runCommand(data, { type: 'session.delete', payload: { id: record.id }, expect: { rev: current.rev } }, Date.now(), NO_HOOKS, connId)
    return send(res, outcome.status, outcome.body)
  }

  return [
    { method: 'POST', path: '/api/sessions', handler: async ({ res, body }) => create(res, objectOf(body)) },

    {
      method: 'POST',
      path: '/api/sessions/:id/send',
      handler: async ({ res, params, body }) => {
        const { text } = objectOf(body)
        if (typeof text === 'string' && text.length > TEXT_MAX) return send(res, 400, { error: `A message is up to ${TEXT_MAX} characters.` })
        return answer(res, await (await manager).send(params.id!, typeof text === 'string' ? text : ''))
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/interrupt',
      handler: async ({ res, params }) => {
        if (!(await find(params.id))) return send(res, 404, NOT_HERE)
        const archived = (await manager).archivedRefusal(params.id!)
        if (archived) return refusal(res, archived)
        return send(res, 200, { ok: true, interrupted: await (await manager).interrupt(params.id!) })
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/close',
      handler: async ({ res, params }) => {
        if (!(await find(params.id))) return send(res, 404, NOT_HERE)
        await (await manager).close(params.id!)
        return send(res, 200, { ok: true })
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/view',
      handler: async ({ res, params, body }) => {
        const { to, force } = objectOf(body)
        if (to !== 'chat' && to !== 'terminal') return send(res, 400, { error: 'Switch to the chat or to the terminal.' })
        if (force !== undefined && typeof force !== 'boolean') return send(res, 400, { error: 'force is true or false.' })
        const switched = await (await switcher).switchView(params.id!, to, { force })
        if (switched.ok) return send(res, 200, { view: switched.view, session: await find(params.id) })
        if ('needsConfirm' in switched) return send(res, 200, { needsConfirm: true, reason: switched.reason, queued: switched.queued })
        return refusal(res, switched)
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/prompts/:promptId',
      handler: async ({ res, params, body }) => {
        const archived = (await manager).archivedRefusal(params.id!)
        if (archived) return refusal(res, archived)
        const answered = await (await manager).answer(params.id!, params.promptId!, objectOf(body).reply as never)
        return answered.ok ? send(res, 200, { ok: true }) : send(res, answered.status, { error: answered.error })
      },
    },

    {
      method: 'GET',
      path: '/api/sessions/:id/models',
      handler: async ({ res, params }) => {
        if (!(await find(params.id))) return send(res, 404, NOT_HERE)
        return send(res, 200, { models: await (await manager).models(params.id!) })
      },
    },

    {
      method: 'PATCH',
      path: '/api/sessions/:id',
      handler: async ({ res, params, body }) => {
        const record = await find(params.id)
        if (!record) return send(res, 404, NOT_HERE)
        // An archived project's sessions are read-only, a rename included (sessions.md rule 22, BUG-093).
        const archived = (await manager).archivedRefusal(record.id)
        return archived ? refusal(res, archived) : patch(res, record, objectOf(body))
      },
    },

    {
      method: 'DELETE',
      path: '/api/sessions/:id',
      handler: async ({ req, res, params }) => {
        const record = await find(params.id)
        return record ? remove(req, res, record) : send(res, 404, NOT_HERE)
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/restore',
      handler: async ({ res, params }) => {
        const data = await store
        const pending = data.get().pendingDeletes.find((d) => d.kind === 'session' && d.recordId === params.id)
        if (!pending) return send(res, 409, { error: 'That session was already deleted for good.' })
        const outcome = runCommand(data, { type: 'session.undoDelete', payload: { id: pending.id } })
        return send(res, outcome.status, outcome.body)
      },
    },

    {
      method: 'GET',
      path: '/api/sessions/:id',
      handler: async ({ res, params }) => {
        const record = await find(params.id)
        return record ? send(res, 200, { session: record }) : send(res, 404, NOT_HERE)
      },
    },

    {
      method: 'GET',
      path: '/api/sessions/:id/history',
      handler: async ({ res, params, url }) => {
        const record = await find(params.id)
        if (!record) return send(res, 404, NOT_HERE)
        const cursor = url.searchParams.get('before')
        if (cursor !== null && !/^\d{1,9}$/.test(cursor)) return send(res, 400, { error: 'before must be a whole number.' })
        // The latest page says which turns had ended: read before the transcript, so a turn that ends during the read is never counted as in the file (T16.21).
        const ended = cursor === null ? { endedTurns: (await manager).endedTurns(record.id) } : {}
        const file = await findTranscript(record.claudeSessionId, homes())
        if (file) {
          const page = await readHistory(file, cursor === null ? undefined : Number(cursor))
          // A page that is not the newest ends where the next newer one starts: that line's time bounds the receipts it shows (T17.07).
          const until = cursor === null ? undefined : (await readHistory(file, Number(cursor) + 1)).items.at(-1)?.at
          const marked = { ...page, items: applySwitchMarks(page.items, record.switches, { first: page.earlier === undefined, latest: cursor === null, ...(until !== undefined && { until }) }) }
          return send(res, 200, { ...(cursor === null && record.stopped ? { ...marked, items: withoutAppStop(marked.items) } : marked), ...ended })
        }
        // Claude has worked here (so there was a transcript), the process is closed and the file is not there: the page says so (C-CHAT-18).
        // A session open in this run may be ahead of its transcript (Claude writes it a moment after a turn starts), so it is never gone.
        return send(res, 200, { items: [], ...ended, ...(record.lastActivityAt !== undefined && !(await manager).isOpen(record.id) && { gone: true }) })
      },
    },

    {
      method: 'GET',
      path: '/api/sessions/:id/live',
      handler: async ({ res, params }) => {
        if (!(await find(params.id))) return send(res, 404, NOT_HERE)
        const chat = await manager
        const id = params.id!
        const live = chat.liveOf(id)
        // While a turn runs it belongs to the stream: the page shows these items in place of the transcript's lines of the same turn (T16.19).
        const turn = live ? { turn: { startedAt: live.startedAt, items: chat.turnItems(id) } } : {}
        return send(res, 200, { live: live ?? { state: 'none' }, prompts: chat.prompts(id), items: heldItems(chat.items(id), chat.paused(id)), ...turn })
      },
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/messages/:messageId/send',
      handler: async ({ res, params }) => answer(res, await (await manager).sendPaused(params.id!, params.messageId!)),
    },

    {
      method: 'PATCH',
      path: '/api/sessions/:id/messages/:messageId',
      handler: async ({ res, params, body }) => answer(res, await (await manager).editMessage(params.id!, params.messageId!, objectOf(body).text as string)),
    },

    {
      method: 'DELETE',
      path: '/api/sessions/:id/messages/:messageId',
      handler: async ({ res, params }) => answer(res, await (await manager).removeMessage(params.id!, params.messageId!)),
    },

    {
      method: 'POST',
      path: '/api/sessions/:id/messages/:messageId/hold',
      handler: async ({ res, params }) => {
        const held: HoldResult = await (await manager).holdMessage(params.id!, params.messageId!)
        return held.ok ? send(res, 200, held) : refusal(res, held)
      },
    },

    {
      method: 'DELETE',
      path: '/api/sessions/:id/messages/:messageId/hold',
      handler: async ({ res, params }) => answer(res, await (await manager).releaseHold(params.id!, params.messageId!)),
    },

    { method: 'POST', path: '/api/sessions/:id/resume', handler: async ({ res, params }) => answer(res, await (await manager).resume(params.id!)) },

    {
      method: 'DELETE',
      path: '/api/sessions/:id/paused',
      handler: async ({ res, params }) => {
        const removed = await (await manager).removeAllPaused(params.id!)
        return removed.ok ? send(res, 200, removed) : refusal(res, removed)
      },
    },
  ]
}
