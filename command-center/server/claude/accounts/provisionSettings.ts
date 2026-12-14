// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/setup/claude-profile-settings.ts and claude-profile-state.ts
/**
 * The two JSON files an account home takes from System default's without taking its login (ADR-022 item 6): `settings.json`, key
 * by key, and the shared keys of `.claude.json`. Anything Claude saved in the account's own copy, like `/model`, survives.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { writeFileAtomic } from '../../host/files.ts'
import { absent, lstatIfPresent } from './provisionShare.ts'
import type { Outcome } from './provisionShare.ts'

type Json = Record<string, unknown>
type Read = { kind: 'present'; value: Json } | { kind: 'absent' } | { kind: 'unreadable'; syntax: boolean }

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A JSON object file, read without its byte-order mark; one that does not parse is `unreadable`, never taken for empty. */
async function readObject(file: string): Promise<Read> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (e) {
    return absent(e) ? { kind: 'absent' } : { kind: 'unreadable', syntax: false }
  }
  try {
    const value: unknown = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
    return isRecord(value) ? { kind: 'present', value } : { kind: 'unreadable', syntax: true }
  } catch {
    return { kind: 'unreadable', syntax: true }
  }
}

const write = (file: string, value: Json) => writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`)

/** Digests, not values, so a proxy key in the settings is not stored a second time. */
const digests = (value: Json): Record<string, string> =>
  Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, createHash('sha256').update(JSON.stringify(entry)).digest('hex')]))

/**
 * The account's settings: every key the default changed since the last sync takes the default's value (or goes when the default
 * dropped it); a key only the account has, or changed itself, stays. Without a record every key of the default applies once.
 */
function merge(defaults: Json, now: Record<string, string>, current: Json, last: Json | undefined): Json {
  const settings = { ...current }
  if (!last) return Object.assign(settings, defaults)
  for (const key of new Set([...Object.keys(now), ...Object.keys(last)])) {
    if (last[key] === now[key]) continue
    if (Object.hasOwn(defaults, key)) settings[key] = defaults[key]
    else delete settings[key]
  }
  return settings
}

/**
 * Brings the account's `settings.json` up to the default's. `record` is the digest file beside the account's home, outside the
 * folder Claude reads. An entry that is already equal is not rewritten (T21.04 keeps `hooks` there).
 */
export async function syncSettings(source: string, target: string, record: string): Promise<Outcome> {
  if ((await lstatIfPresent(target))?.isSymbolicLink()) return 'user-owned'
  const input = await readObject(source)
  if (input.kind === 'unreadable') throw new Error('The default settings.json cannot be read')
  const defaults = input.kind === 'present' ? input.value : {}
  const current = await readObject(target)
  // A copy that does not parse is replaced; one that could not be read at all is left.
  if (current.kind === 'unreadable' && !current.syntax) throw new Error("The account's settings.json cannot be read")
  const lastRead = await readObject(record)
  const now = digests(defaults)
  const settings = merge(defaults, now, current.kind === 'present' ? current.value : {}, lastRead.kind === 'present' ? lastRead.value : undefined)
  const unchanged = current.kind === 'present' ? isDeepStrictEqual(settings, current.value) : current.kind === 'absent' && input.kind === 'absent'
  if (!unchanged) await write(target, settings)
  if (!isDeepStrictEqual(now, lastRead.kind === 'present' ? lastRead.value : undefined)) await writeFileAtomic(record, `${JSON.stringify(now)}\n`)
  return unchanged ? 'unchanged' : 'synced'
}

// Unknown state belongs to the account; only deliberate configuration is shared. `oauthAccount` and every other login key are not here.
const SHARED_CONFIG_KEYS = [
  'apiKeyHelper', 'installMethod', 'autoUpdates', 'autoUpdatesProtectedForNative', 'theme', 'verbose', 'preferredNotifChannel',
  'shiftEnterKeyBindingInstalled', 'editorMode', 'hasUsedBackslashReturn', 'autoCompactEnabled', 'autoScrollEnabled', 'showTurnDuration',
  'externalEditorContext', 'showMessageTimestamps', 'diffTool', 'env', 'todoFeatureEnabled', 'showExpandedTodos', 'briefTranscript',
  'diffSidebarOpen', 'messageIdleNotifThresholdMs', 'autoConnectIde', 'autoInstallIdeExtension', 'fileCheckpointingEnabled',
  'terminalProgressBarEnabled', 'showStatusInTerminalTab', 'taskCompleteNotifEnabled', 'inputNeededNotifEnabled', 'agentPushNotifEnabled',
  'respectGitignore', 'claudeInChromeDefaultEnabled', 'hasCompletedClaudeInChromeOnboarding', 'lspRecommendationDisabled',
  'lspRecommendationNeverPlugins', 'copyFullResponse', 'copyOnSelect', 'leftArrowOpensAgents', 'defaultToAgentsView', 'prStatusFooterEnabled',
  'remoteControlAtStartup', 'autoUploadSessions', 'autoAddRemoteControlDaemonWorker', 'remoteDialogSeen', 'workflowSizeGuideline',
  'favoritePlugins', 'preferTmuxOverIterm2', 'codeReviewLastEffort', 'codeReviewLastMaxFindings', 'bypassPermissionsModeAccepted', 'mcpServers',
] as const

const SHARED_PROJECT_KEYS = [
  'allowedTools', 'mcpContextUris', 'mcpServers', 'enabledMcpjsonServers', 'disabledMcpjsonServers',
  'hasClaudeMdExternalIncludesApproved', 'hasTrustDialogAccepted',
] as const

const pick = (source: Json, keys: readonly string[]): Json => Object.fromEntries(keys.filter((key) => Object.hasOwn(source, key)).map((key) => [key, source[key]]))

/** The part of the default's `.claude.json` an account takes. */
export function sharedState(source: Json): Json {
  const shared = pick(source, SHARED_CONFIG_KEYS)
  if (isRecord(source.projects)) {
    const projects: Json = {}
    for (const [folder, entry] of Object.entries(source.projects)) {
      const selected = isRecord(entry) ? pick(entry, SHARED_PROJECT_KEYS) : {}
      if (Object.keys(selected).length > 0) projects[folder] = selected
    }
    if (Object.keys(projects).length > 0) shared.projects = projects
  }
  if (source.hasCompletedOnboarding === true) shared.hasCompletedOnboarding = true
  if (isRecord(source.customApiKeyResponses) && Array.isArray(source.customApiKeyResponses.rejected)) {
    const rejected = source.customApiKeyResponses.rejected.filter((value) => typeof value === 'string')
    if (rejected.length > 0) shared.customApiKeyResponses = { rejected }
  }
  return shared
}

function mergeProjects(current: unknown, source: Json): unknown {
  if (current !== undefined && !isRecord(current)) return current
  const projects: Json = { ...current }
  for (const [folder, entry] of Object.entries(source)) {
    const own = projects[folder]
    if (isRecord(entry) && (own === undefined || isRecord(own))) {
      projects[folder] = { ...own, ...entry, ...(own?.hasTrustDialogAccepted === true ? { hasTrustDialogAccepted: true } : {}) }
    }
  }
  return projects
}

function mergeRejected(current: unknown, source: Json): unknown {
  if (current !== undefined && !isRecord(current)) return current
  const previous = current?.rejected
  if ((previous !== undefined && !Array.isArray(previous)) || !Array.isArray(source.rejected)) return current
  return { ...current, rejected: [...new Set([...(previous ?? []), ...source.rejected])] }
}

/** The account's `.claude.json` with `shared` laid over it; keys only the account has stay. */
export function mergeState(current: Json, shared: Json): Json {
  const config = { ...current }
  for (const [key, value] of Object.entries(shared)) {
    if (key === 'hasCompletedOnboarding') config[key] = current[key] ?? true
    else if (key === 'customApiKeyResponses' && isRecord(value)) config[key] = mergeRejected(current[key], value)
    else if (key === 'projects' && isRecord(value)) config[key] = mergeProjects(current[key], value)
    else if (key === 'mcpServers' && isRecord(current[key]) && isRecord(value)) config[key] = { ...current[key], ...value }
    else config[key] = value
  }
  return config
}

/** Gives the account's `.claude.json` the default's shared keys; never the login, and never a file it cannot parse. */
export async function syncState(source: string, target: string): Promise<Outcome> {
  if ((await lstatIfPresent(target))?.isSymbolicLink()) return 'user-owned'
  const input = await readObject(source)
  if (input.kind === 'unreadable') throw new Error('The default .claude.json cannot be read')
  if (input.kind === 'absent') return 'absent'
  const current = await readObject(target)
  if (current.kind === 'unreadable') throw new Error("The account's .claude.json cannot be read")
  const own = current.kind === 'present' ? current.value : {}
  const config = mergeState(own, sharedState(input.value))
  if (current.kind === 'present' && isDeepStrictEqual(config, own)) return 'unchanged'
  await write(target, config)
  return 'synced'
}
