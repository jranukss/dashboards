/**
 * A general task's conversation as a chat session (T18.02, R-CL-41, R-TASK-7, product/v2/flows/project-and-general-sessions.md part B). v1 kept the
 * conversation on the task (`task.chat`) and ran each message as one `claude -p` call. The first time Juan opens such a task, its conversation becomes
 * the task's one session: read-only, in the conversations folder, on the same Claude session id, so the transcript gives the earlier messages and
 * the next message continues it. `task.chat` stays as it is, for the fallback when the transcript is gone. The session is not linked from `task.session`,
 * so nothing it does moves the task (Q-022).
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import { SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { resolveFolder } from '../../host/folders.ts'
import type { Store } from '../../store/store.ts'
import { findTranscript } from '../transcript.ts'

export const TRANSCRIPT_GONE = "Can't continue this conversation: its transcript is gone."
export const NO_CONVERSATION = 'There is no conversation to open yet.'
export const NO_TASK = 'That task is not here any more.'

export type AdoptResult = { ok: true; session: ClaudeSession; created: boolean } | { ok: false; status: 404 | 409; error: string; reason?: 'transcript-gone' }

export interface AdoptOptions {
  store: Store
  /** Claude CLI's home, where `projects/` holds the transcripts. */
  home: string
  /** The folder general conversations run in. */
  cwd: string
  now?: () => number
}

/** The task's conversation session: the one it has already, or one made from its saved v1 conversation. */
export async function adoptConversation({ store, home, cwd, now = Date.now }: AdoptOptions, taskId: string): Promise<AdoptResult> {
  const task = store.get().tasks.find((t) => t.id === taskId)
  if (!task) return { ok: false, status: 404, error: NO_TASK }
  const owner = { kind: 'task', taskId } as const
  const existing = sessionsByOwner(store.get().sessions, owner).at(-1)
  if (existing) return { ok: true, session: existing, created: false }
  const chat = task.chat
  if (!chat) return { ok: false, status: 409, error: NO_CONVERSATION }
  const transcript = await findTranscript(chat.sessionId, home)
  // A conversation Claude never answered has nothing to continue either: the saved messages are all there is.
  if (!transcript) return { ok: false, status: 409, error: TRANSCRIPT_GONE, reason: 'transcript-gone' }

  // The folder the session runs in must be there before its first message, as for a conversation made from the page.
  await fs.mkdir(cwd, { recursive: true })
  const folder = await resolveFolder(cwd)
  const at = now()
  const session = store.apply((draft) => {
    // Two windows asking at once, or a session made while the transcript was looked up: one session only.
    const already = sessionsByOwner(draft.sessions, owner).at(-1) ?? draft.sessions.find((s) => s.claudeSessionId === chat.sessionId)
    if (already) return { session: already, created: false }
    const last = chat.messages.at(-1)?.at ?? chat.startedAt
    const made: ClaudeSession = {
      id: randomUUID(),
      claudeSessionId: chat.sessionId,
      // A conversation v1 started: it ran on Juan's own login.
      accountId: SYSTEM_ACCOUNT,
      owner,
      cwd: folder.ok ? folder.path : cwd,
      title: task.title,
      view: 'chat',
      permissionMode: 'default',
      readOnly: true,
      state: 'idle',
      createdAt: chat.startedAt,
      updatedAt: at,
      lastActivityAt: last,
      rev: 0,
    }
    draft.sessions.push(made)
    return { session: made, created: true }
  })
  return { ok: true, ...session }
}
