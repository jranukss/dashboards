// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/setup/claude-profile-history.ts
/**
 * The conversation history an account home shares with System default's, so any session can continue on any account (ADR-022
 * item 6). `sessions` is not here: its live-process registry belongs to each folder.
 */
import path from 'node:path'
import { linkDirectory } from './provisionShare.ts'
import type { Outcome } from './provisionShare.ts'

export const HISTORY_DIRS = [
  'projects',
  'session-env',
  'file-history',
  'shell-snapshots',
  'todos',
  'paste-cache',
  'tasks',
  'plans',
  'transcripts',
] as const

/**
 * Links the account's `name` folder to the default home's. Orca moves what the account already kept there into the default
 * home first; this does not, because nothing may be written under the default home (R-ACC-5), so a folder with things in it
 * stays the account's own (`user-owned`).
 */
export const linkHistoryDir = (defaultHome: string, accountHome: string, name: string, platform: NodeJS.Platform): Promise<Outcome> =>
  linkDirectory(path.join(defaultHome, name), path.join(accountHome, name), platform)
