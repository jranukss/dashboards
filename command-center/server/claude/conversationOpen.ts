/**
 * Continuing a general task's conversation outside the page (R-CL-41, CR-003): `claude --resume <id>` in a terminal in
 * the conversations folder, or the conversation imported as a copy into the Claude desktop app. Only the session id the
 * store holds is ever passed on, never text from the page.
 */
import fs from 'node:fs/promises'
import { open } from '../host/opener.ts'
import { hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'
import { openTerminal } from '../host/terminal.ts'
import type { Store } from '../store/store.ts'
import { TRANSCRIPT_GONE } from './conversation.ts'
import { findTranscript } from './transcript.ts'

export type OpenAs = 'terminal' | 'app'
export type OpenOutcome = { ok: true } | { ok: false; status: 404 | 409 | 500; error: string }

export const NO_CONVERSATION = 'There is no conversation to open yet.'

export interface OpenConversationOptions {
  store: Store
  /** Claude CLI's home, where `projects/` holds the transcripts. */
  home: string
  /** The folder the conversations run in. */
  cwd: string
  /** The `claude` program, as the helper calls find it. */
  bin: () => string
  host?: HostEnv
}

/** `claude --resume`'s command line: a test stub is a script, which runs with Node. */
export const commandFor = (bin: string, sessionId: string) => (/\.(mjs|js)$/i.test(bin) ? [process.execPath, bin, '--resume', sessionId] : [bin, '--resume', sessionId])

export async function openConversation({ store, home, cwd, bin, host = hostEnv() }: OpenConversationOptions, taskId: string, as: OpenAs): Promise<OpenOutcome> {
  const task = store.get().tasks.find((t) => t.id === taskId)
  if (!task) return { ok: false, status: 404, error: 'That task is not here any more.' }
  if (!task.chat) return { ok: false, status: 409, error: NO_CONVERSATION }
  if (!(await findTranscript(task.chat.sessionId, home))) return { ok: false, status: 409, error: TRANSCRIPT_GONE }
  const result =
    as === 'terminal'
      ? await fs.mkdir(cwd, { recursive: true }).then(() => openTerminal(cwd, commandFor(bin(), task.chat!.sessionId), store.get().settings.terminal, { host }))
      : await open(`claude://resume?session=${task.chat.sessionId}`, { host })
  return result.ok ? { ok: true } : { ok: false, status: 500, error: result.reason }
}
