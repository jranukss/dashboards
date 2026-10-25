/**
 * Links each pending desktop launch to the Claude session it started (R-CL-11, R-CL-12, ADR-005).
 * The desktop app picks its own session id, so a launch is matched by folder and time. Pure: the
 * follower reads the files and hands the facts in; T07.03 writes the result to the tasks.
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

/** A `SessionStart` hook event: the session that started, and where. */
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

/**
 * The links for every pending desktop launch (a task whose session has `launch` and no
 * `cliSessionId`), oldest launch first. Each launch takes the first match, in this order:
 * 1. the earliest desktop record in the same folder created at or after the launch (less the skew);
 * 2. a `SessionStart` hook in the same folder, at or after the launch;
 * 3. the earliest desktop transcript in the same folder born at or after the launch.
 * A session already linked to a task, or to an earlier launch in this call, is never used again.
 */
export function linkPendingLaunches(tasks: readonly Task[], records: readonly DesktopRecord[], transcripts: readonly DesktopTranscript[], hookStarts: readonly HookStart[]): Link[] {
  const taken = new Set<string>()
  for (const { session } of tasks) {
    if (session?.cliSessionId) taken.add(session.cliSessionId)
    if (session?.desktopSessionId) taken.add(session.desktopSessionId)
  }
  const pending = tasks
    .flatMap((task) => (task.session?.kind === 'desktop' && task.session.launch && !task.session.cliSessionId ? [{ task, folder: task.session.folder, from: task.session.launch.at - LAUNCH_SKEW_MS }] : []))
    .sort((a, b) => a.from - b.from)

  const links: Link[] = []
  for (const { task, folder, from } of pending) {
    const free = (id: string) => !taken.has(id)
    const here = (cwd: string | undefined) => !!cwd && sameFolder(cwd, folder)
    const record = records
      .filter((r): r is DesktopRecord & { cliSessionId: string } => !!r.cliSessionId && free(r.cliSessionId) && free(r.sessionId) && here(r.cwd) && (r.createdAt ?? 0) >= from)
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0]
    const hook = hookStarts.filter((h) => free(h.sessionId) && here(h.cwd) && h.at >= from).sort((a, b) => a.at - b.at)[0]
    const transcript = transcripts.filter((t) => free(t.id) && here(t.cwd) && t.bornAt >= from).sort((a, b) => a.bornAt - b.bornAt)[0]

    let link: Link | undefined
    if (record) link = { taskId: task.id, cliSessionId: record.cliSessionId, desktopSessionId: record.sessionId }
    else if (hook) link = { taskId: task.id, cliSessionId: hook.sessionId, desktopSessionId: records.find((r) => r.cliSessionId === hook.sessionId)?.sessionId }
    else if (transcript) link = { taskId: task.id, cliSessionId: transcript.id, desktopSessionId: records.find((r) => r.cliSessionId === transcript.id)?.sessionId }
    if (!link) continue
    taken.add(link.cliSessionId)
    if (link.desktopSessionId) taken.add(link.desktopSessionId)
    links.push(link)
  }
  return links
}
