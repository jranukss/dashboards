/**
 * Links each pending desktop launch to the Claude session it started (R-CL-11, R-CL-12, ADR-005).
 * The desktop app picks its own session id, so a launch is matched by folder and time, and by the
 * prompt when several launches wait in one folder. A hook event counts only through the app's record of that session. Pure: the follower reads the files and hands the
 * facts in, and writes the result to the tasks.
 */
import type { Task } from '../../shared/model.ts'
import { sameFolder } from '../host/folders.ts'
import type { DesktopRecord } from './desktop.ts'

/** Clock skew allowed between the desktop app and this server. */
export const LAUNCH_SKEW_MS = 2000

/** A transcript the desktop app started: its id, working folder and when the file appeared. */
export interface DesktopTranscript {
  id: string
  cwd: string
  bornAt: number
}

/** The first hook event of a session, of any type: the session that started, and where. */
export interface HookStart {
  sessionId: string
  cwd: string
  at: number
}

export interface Link {
  taskId: string
  cliSessionId: string
  /** Known when the app's record for the session was found. */
  desktopSessionId?: string
}

/** True when one text is the other or starts with it: Juan may edit the prompt in Claude desktop before sending. */
export function promptsMatch(prompt: string, firstMessage: string): boolean {
  const a = prompt.trim()
  const b = firstMessage.trim()
  return !!a && !!b && (a.startsWith(b) || b.startsWith(a))
}

interface Candidate {
  cliSessionId: string
  desktopSessionId?: string
  cwd: string
  at: number
}

/**
 * The links for every pending desktop launch (a task whose session has `launch` and no
 * `cliSessionId`). Sessions are taken in this order: desktop records by `createdAt`, then
 * hook starts that have a record, then desktop transcripts by birth. A session can go to a launch in the same
 * folder made at or before it (less the skew). Of the launches that qualify, it goes to:
 * 1. the one whose stored prompt matches the session's first message (`firstMessages`, by CLI session
 *    id). This pass covers every session first, so no session takes the place of another's match;
 * 2. else the oldest one, in a second pass.
 * A session already linked to a task, or to a launch in this call, is never used again. A pending
 * launch never expires (Q-024).
 */
export function linkPendingLaunches(
  tasks: readonly Task[],
  records: readonly DesktopRecord[],
  transcripts: readonly DesktopTranscript[],
  hookStarts: readonly HookStart[],
  firstMessages: ReadonlyMap<string, string> = new Map(),
): Link[] {
  const taken = new Set<string>()
  for (const { session } of tasks) {
    if (session?.cliSessionId) taken.add(session.cliSessionId)
    if (session?.desktopSessionId) taken.add(session.desktopSessionId)
  }
  const launches = tasks
    .flatMap((task) => (task.session?.kind === 'desktop' && task.session.launch && !task.session.cliSessionId ? [{ task, prompt: task.session.prompt, folder: task.session.folder, from: task.session.launch.at - LAUNCH_SKEW_MS }] : []))
    .sort((a, b) => a.from - b.from)
  if (!launches.length) return []

  const desktopIdOf = (cliSessionId: string) => records.find((r) => r.cliSessionId === cliSessionId)?.sessionId
  const free = (id: string) => !taken.has(id)
  const candidates: Candidate[] = [
    ...records
      .filter((r): r is DesktopRecord & { cliSessionId: string; cwd: string } => !!r.cliSessionId && !!r.cwd)
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
      .map((r) => ({ cliSessionId: r.cliSessionId, desktopSessionId: r.sessionId, cwd: r.cwd, at: r.createdAt ?? 0 })),
    // A hook event alone never links: the desktop app's own record for that session must exist (ADR-009), or a terminal session in the folder would take the launch.
    ...[...hookStarts]
      .sort((a, b) => a.at - b.at)
      .flatMap((h) => {
        const desktopSessionId = desktopIdOf(h.sessionId)
        return desktopSessionId ? [{ cliSessionId: h.sessionId, desktopSessionId, cwd: h.cwd, at: h.at }] : []
      }),
    ...[...transcripts].sort((a, b) => a.bornAt - b.bornAt).map((t) => ({ cliSessionId: t.id, desktopSessionId: desktopIdOf(t.id), cwd: t.cwd, at: t.bornAt })),
  ]

  const links: Link[] = []
  const linked = new Set<Task>()
  const assign = (wants: (launch: (typeof launches)[number], session: Candidate) => boolean) => {
    for (const c of candidates) {
      if (!free(c.cliSessionId) || (c.desktopSessionId && !free(c.desktopSessionId))) continue
      const launch = launches.find((l) => !linked.has(l.task) && c.at >= l.from && sameFolder(c.cwd, l.folder) && wants(l, c))
      if (!launch) continue
      linked.add(launch.task)
      taken.add(c.cliSessionId)
      if (c.desktopSessionId) taken.add(c.desktopSessionId)
      links.push({ taskId: launch.task.id, cliSessionId: c.cliSessionId, ...(c.desktopSessionId && { desktopSessionId: c.desktopSessionId }) })
    }
  }
  assign((launch, c) => {
    const first = firstMessages.get(c.cliSessionId)
    return first !== undefined && promptsMatch(launch.prompt, first)
  })
  assign(() => true)
  return links
}
