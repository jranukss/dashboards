/** Opening the empty session page of a project (product/v2/flows/project-and-general-sessions.md part A step 1), from the tab's New session and from the command bar. */
import { useMemo } from 'react'
import type { Project } from '../../../shared/model.ts'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { checkFolder } from '../../data/api.ts'
import { useSessions } from '../../data/cache.ts'
import { waitingCount } from './sessionList.ts'

/** The empty session page. Nothing exists on the server until its first message is sent. */
export const newSessionPath = (projectId: string) => `/sessions/new?project=${encodeURIComponent(projectId)}`

/** The empty session page of a general task's conversation, with the task's title and details in the box (T18.02). */
export const newTaskSessionPath = (taskId: string) => `/sessions/new?for=${encodeURIComponent(taskId)}`

/** C-START-19 */
export const folderGoneText = (projectName: string) => `Couldn't start Claude: ${projectName}'s folder isn't on this machine any more.`

/**
 * Checks the project's folder before the empty page opens (R-OS-10). A missing folder is refused here with C-START-19 and nothing opens;
 * a check that could not be made lets the page open, and the first message's own check decides.
 */
export async function checkNewSession(project: Project): Promise<{ ok: true } | { ok: false; error: string }> {
  const checked = await checkFolder(project.folder).catch(() => undefined)
  return checked && !checked.ok ? { ok: false, error: folderGoneText(project.name) } : { ok: true }
}

/** How many of a project's own sessions wait for Juan: the tab's count (C-SES-13). */
export function useWaitingSessions(projectId: string): number {
  const sessions = useSessions()
  return useMemo(() => waitingCount(sessionsByOwner(sessions, { kind: 'project', projectId })), [sessions, projectId])
}
