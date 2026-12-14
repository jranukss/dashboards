// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/setup/claude-profile-provisioning.ts and claude-profile-report.ts
/**
 * Gives an account home Juan's own settings, memory, skills and history, and nothing of his login (ADR-022 item 6, R-ACC-5):
 * folders become links to System default's, files are copied, `settings.json` and `.claude.json` are synced key by key.
 * Safe to run again and again: what is already right is reported `unchanged` and not written. The default home is only read.
 */
import { mkdir, readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { errorReason } from '../../host/paths.ts'
import { HISTORY_DIRS, linkHistoryDir } from './provisionHistory.ts'
import { syncSettings, syncState } from './provisionSettings.ts'
import { absent, copyFileTo, kindOf, linkDirectory } from './provisionShare.ts'
import type { Outcome } from './provisionShare.ts'

/** What happened to one thing an account home shares, named by its file or folder. */
export interface SurfaceReport {
  surface: string
  outcome: Outcome
  /** Why, in words, when `outcome` is `failed`; never a path's contents. */
  error?: string
}

export interface ProvisionArgs {
  /** System default's Claude home (R-OS-1); read only. */
  defaultHome: string
  accountHome: string
  platform: NodeJS.Platform
  /** The user's home folder; where `CLAUDE.md` is imported from and `.claude.json` sits when the default home is `~/.claude`. */
  userHome?: string
}

// Claude's own runtime state: never shared (the same list as Claude's host-config snapshot excludes).
const RUNTIME_STATE = new Set([
  '.claude.json', '.claude.json.backup', '.credentials.json', '.session_ingress_token', 'active-time.json', 'antproto.json', 'api-dumps',
  'backups', 'bridge-spawn', 'cache', 'ccr', 'ccr-home-seed.json', 'chrome', 'computer-use.lock', 'daemon', 'debug', 'downloads',
  'dump-prompts', 'feedback', 'feedback-bundles', 'file-history', 'file-transfers', 'gh-pr-status-cache.json', 'hfi-auth.json',
  'history.jsonl', 'ide', 'image-cache', 'jobs', 'local', 'local-settings', 'logs', 'loop.md', 'mcp-discovery-cache',
  'mcp-needs-auth-cache.json', 'mcp-skill-archives', 'paste-cache', 'plans', 'policy-limits.json', 'project-settings', 'projects', 'remote',
  'remote-control', 'remote-settings.json', 'scratch', 'seed-admin', 'server-sessions.json', 'server.lock', 'session-env', 'sessions',
  'shares', 'shell-snapshots', 'startup-perf', 'state', 'stats-cache.json', 'statsig', 'storage-v2', 'systemd', 'tasks', 'teams', 'telemetry',
  'todos', 'traces', 'uploads', 'usage-data',
])

// Saved copies (`settings.json.bak.1`, `x.old`, `x.tmp`, `x~`, `settings copy.json`) can hold old keys; only unambiguous forms.
const DATA_EXT = '(json[5cl]?|ya?ml|toml|txt|ini|env|conf|cfg|xml|plist|db|sqlite3?)'
const SAVED_COPY = /\.(bak|backup|orig|old)\d*([-_ ~][^.]*)?(\.[\d\-_:tz]+)*$|\.tmp$|~$/
const CLAUDE_WRITE_TEMP = /\.tmp\.(?:[0-9a-f]{8}|\d+\.[0-9a-f]{12})$/
const JSON_BACKUP = /\.json\.(bak|backup|orig|old)\d*(\.[^.]+)*$/
const BACKUP_BEFORE_EXT = new RegExp(`\\.(bak|backup|orig|old)\\d*\\.${DATA_EXT}$`)
const DATA_COPY = new RegExp(` (- )?copy( \\d+| \\(\\d+\\))?\\.${DATA_EXT}$`)

/** Whether the default home's `name` is for the account at all. Hidden entries (`.credentials*` among them) never are. */
function isShared(name: string): boolean {
  const lower = name.toLowerCase()
  return !(
    name.startsWith('.') ||
    RUNTIME_STATE.has(lower) ||
    lower === 'settings.json' ||
    lower.startsWith('daemon') ||
    lower.startsWith('agent-memory')
  )
}

/** A file that is a saved copy of something, not the thing (`settings.local.json` is the thing). */
const isSavedCopy = (lower: string) =>
  lower !== 'settings.local.json' && (SAVED_COPY.test(lower) || JSON_BACKUP.test(lower) || DATA_COPY.test(lower) || CLAUDE_WRITE_TEMP.test(lower) || BACKUP_BEFORE_EXT.test(lower))

const MEMORY_IMPORT = '@~/.claude/CLAUDE.md\n'

/**
 * Provisions `accountHome` from `defaultHome` and says what happened to each thing. One thing that fails does not stop the
 * others: it is reported `failed` with the reason, and the rest finish.
 */
export async function provisionAccount(args: ProvisionArgs): Promise<SurfaceReport[]> {
  const { defaultHome, accountHome, platform } = args
  const userHome = args.userHome ?? os.homedir()
  const defaultIsUserClaude = path.resolve(defaultHome) === path.resolve(userHome, '.claude')
  const report: SurfaceReport[] = []
  const run = async (surface: string, operation: () => Promise<Outcome>) => {
    try {
      report.push({ surface, outcome: await operation() })
    } catch (e) {
      report.push({ surface, outcome: 'failed', error: errorReason(e) })
    }
  }
  await mkdir(accountHome, { recursive: true })

  let names: string[] = []
  try {
    names = (await readdir(defaultHome)).filter(isShared)
  } catch (e) {
    if (!absent(e)) report.push({ surface: path.basename(defaultHome), outcome: 'failed', error: errorReason(e) })
  }
  for (const name of names) {
    await run(name, async () => {
      const source = path.join(defaultHome, name)
      const target = path.join(accountHome, name)
      const kind = await kindOf(source)
      if (kind === 'folder') return linkDirectory(source, target, platform)
      if (kind !== 'file' || isSavedCopy(name.toLowerCase())) return 'absent'
      // The default `~/.claude/CLAUDE.md` is imported, so Claude does not load it twice; a custom default home's is copied.
      return name === 'CLAUDE.md' && defaultIsUserClaude ? copyFileTo(source, target, () => Buffer.from(MEMORY_IMPORT)) : copyFileTo(source, target)
    })
  }
  for (const name of HISTORY_DIRS) await run(name, () => linkHistoryDir(defaultHome, accountHome, name, platform))
  await run('settings.json', () =>
    // The digest record sits beside the home, outside the folder Claude reads.
    syncSettings(path.join(defaultHome, 'settings.json'), path.join(accountHome, 'settings.json'), path.join(path.dirname(accountHome), 'settings-sync.json')),
  )
  // With no CLAUDE_CONFIG_DIR, Claude keeps its state beside `~/.claude`, not in it; with one, in the folder.
  const beside = path.join(userHome, '.claude.json')
  const defaultState = defaultIsUserClaude && (await kindOf(beside)) === 'file' ? beside : path.join(defaultHome, '.claude.json')
  await run('.claude.json', () => syncState(defaultState, path.join(accountHome, '.claude.json')))
  return report
}
