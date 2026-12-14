/**
 * Which session and account a hook event belongs to (ADR-022 item 7, R-ACC-5). The event names a session through
 * `CC_APP_SESSION` (a terminal the app opened) or Claude's `session_id`; the session record says which account it runs
 * on. The path of `transcript_path` never decides: its home is only compared with the record's, to log a mismatch.
 */
// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/routing/claude-observed-config-dirs.ts (the home of a transcript path)
import { realpathSync } from 'node:fs'
import path from 'node:path'
import type { ClaudeSession } from '../../../shared/model.ts'
import type { HookPayload } from './events.ts'

/** The session the event belongs to: the app session `CC_APP_SESSION` names, else the one with Claude's session id. */
export function sessionOfEvent(sessions: readonly ClaudeSession[], payload: Pick<HookPayload, 'appSession' | 'sessionId'>): ClaudeSession | undefined {
  const named = payload.appSession ? sessions.find((s) => s.id === payload.appSession) : undefined
  return named ?? sessions.find((s) => s.claudeSessionId === payload.sessionId)
}

/** The Claude home a transcript path is under (`<home>/projects/<folder>/<id>.jsonl`), or undefined for any other shape. */
export function homeOfTranscript(transcriptPath: string): string | undefined {
  const folder = path.dirname(transcriptPath)
  const projects = path.dirname(folder)
  return path.basename(projects) === 'projects' ? path.dirname(projects) : undefined
}

const real = (file: string): string | undefined => {
  try {
    return realpathSync.native(file)
  } catch {
    return undefined
  }
}

/**
 * Whether two Claude homes are one: the same folder as written (ignoring case on Windows), or with `projects/` reaching
 * the same real folder, which is how shared history (T21.02) looks from either home: a path seen through a link is no mismatch.
 */
export function sameHome(a: string, b: string, platform: NodeJS.Platform = process.platform): boolean {
  const [x, y] = [path.resolve(a), path.resolve(b)]
  if (platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y) return true
  const [rx, ry] = [real(path.join(x, 'projects')), real(path.join(y, 'projects'))]
  return rx !== undefined && ry !== undefined && (platform === 'win32' ? rx.toLowerCase() === ry.toLowerCase() : rx === ry)
}
