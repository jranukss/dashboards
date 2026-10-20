/**
 * Where Claude keeps its files on this machine (R-OS-1, R-OS-2), each overridable by an environment
 * variable (R-OS-4). Every function takes a HostEnv, so tests hand in temp folders instead of the
 * real APPDATA, LOCALAPPDATA and home (R-Q-3). Windows is checked on Juan's machine; the macOS and
 * Linux candidates follow R-OS-2 and are LATER to verify (R-RUN-3).
 */
import { readdirSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface HostEnv {
  readonly env: NodeJS.ProcessEnv
  readonly platform: NodeJS.Platform
  /** The user's home folder. */
  readonly home: string
}

/** This process's environment, or the one given, as a HostEnv. */
export function hostEnv(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): HostEnv {
  const home = (platform === 'win32' ? env.USERPROFILE : env.HOME) || os.homedir()
  return { env, platform, home }
}

/** An environment variable, matched case-insensitively on Windows (`Path` is `PATH`). Empty counts as unset. */
export function envVar(host: HostEnv, name: string): string | undefined {
  if (host.platform !== 'win32') return host.env[name] || undefined
  const key = Object.keys(host.env).find((k) => k.toUpperCase() === name.toUpperCase())
  return (key && host.env[key]) || undefined
}

function pathOf(host: HostEnv) {
  return host.platform === 'win32' ? path.win32 : path.posix
}

export interface Located {
  path: string
  /** The variable that chose this path, when one did. */
  setBy?: string
}

/** Claude CLI's home: `CC_CLAUDE_HOME`, else `CLAUDE_CONFIG_DIR`, else `~/.claude` (R-OS-1). */
export function claudeHome(host: HostEnv = hostEnv()): Located {
  const p = pathOf(host)
  for (const name of ['CC_CLAUDE_HOME', 'CLAUDE_CONFIG_DIR']) {
    const value = envVar(host, name)
    if (value) return { path: p.resolve(value), setBy: name }
  }
  return { path: p.join(host.home, '.claude') }
}

/** Command Center's data folder, as config.ts resolved it, and whether `CC_DATA` chose it. */
export function dataFolder(dataDir: string, host: HostEnv = hostEnv()): Located {
  return envVar(host, 'CC_DATA') ? { path: dataDir, setBy: 'CC_DATA' } : { path: dataDir }
}

/** The folder the desktop app writes its session records into, under its data folder. */
export const DESKTOP_SESSIONS = 'claude-code-sessions'

export interface DesktopData extends Located {
  /** `not-installed` is normal (R-OS-2); `cant-read` means the records are there but unreadable (R-OS-6). */
  state: 'found' | 'not-installed' | 'cant-read'
  reason: string
}

/** The folders that may hold the desktop app's data, in order of preference. */
export function desktopCandidates(host: HostEnv = hostEnv()): string[] {
  const p = pathOf(host)
  if (host.platform === 'win32') {
    const roaming = envVar(host, 'APPDATA') ?? p.join(host.home, 'AppData', 'Roaming')
    const packages = p.join(envVar(host, 'LOCALAPPDATA') ?? p.join(host.home, 'AppData', 'Local'), 'Packages')
    // The Microsoft Store (MSIX) install redirects %APPDATA% into its package folder, whose suffix varies.
    let msix: string[] = []
    try {
      msix = readdirSync(packages, { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name.startsWith('Claude_'))
        .map((e) => p.join(packages, e.name, 'LocalCache', 'Roaming', 'Claude'))
    } catch {
      // No Store apps on this machine.
    }
    return [p.join(roaming, 'Claude'), ...msix]
  }
  if (host.platform === 'darwin') {
    const support = p.join(host.home, 'Library', 'Application Support')
    return [p.join(support, 'Claude-3p'), p.join(support, 'Claude')]
  }
  return [p.join(envVar(host, 'XDG_CONFIG_HOME') ?? p.join(host.home, '.config'), 'Claude')]
}

/**
 * The desktop app's data folder: `CC_CLAUDE_DESKTOP`, else the first candidate that contains
 * `claude-code-sessions` (R-OS-2). None means not installed, which is not an error.
 */
export function desktopData(host: HostEnv = hostEnv()): DesktopData {
  const p = pathOf(host)
  const override = envVar(host, 'CC_CLAUDE_DESKTOP')
  const candidates = override ? [p.resolve(override)] : desktopCandidates(host)
  const setBy = override ? 'CC_CLAUDE_DESKTOP' : undefined
  let unreadable: DesktopData | undefined
  for (const dir of candidates) {
    const state = probeDesktop(dir)
    if (state.state === 'found') return { path: dir, setBy, ...state }
    if (state.state === 'cant-read') unreadable ??= { path: dir, setBy, ...state }
  }
  return (
    unreadable ?? {
      path: override ? candidates[0] : '',
      setBy,
      state: 'not-installed',
      reason: `No ${DESKTOP_SESSIONS} folder in ${candidates.join(' or ')}`,
    }
  )
}

/** Whether this data folder holds readable session records. */
export function probeDesktop(dir: string): Pick<DesktopData, 'state' | 'reason'> {
  const sessions = path.join(dir, DESKTOP_SESSIONS)
  try {
    statSync(sessions)
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'not-installed', reason: `No ${DESKTOP_SESSIONS} folder in ${dir}` }
    return { state: 'cant-read', reason: `Found the desktop app, but can't read its sessions: ${errorReason(e)}` }
  }
  try {
    readdirSync(sessions)
    return { state: 'found', reason: 'Has session records' }
  } catch (e) {
    return { state: 'cant-read', reason: `Found the desktop app, but can't read its sessions: ${errorReason(e)}` }
  }
}

export interface FolderProbe {
  state: 'found' | 'not-found' | 'cant-read'
  reason: string
}

/** Whether a folder exists and can be listed. */
export function probeFolder(dir: string): FolderProbe {
  try {
    if (!statSync(dir).isDirectory()) return { state: 'cant-read', reason: `${dir} is not a folder` }
    readdirSync(dir)
    return { state: 'found', reason: 'Readable' }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'not-found', reason: `No folder at ${dir}` }
    return { state: 'cant-read', reason: `Can't read ${dir}: ${errorReason(e)}` }
  }
}

/** A file-system error in words, without the stack. */
export function errorReason(e: unknown): string {
  const err = e as NodeJS.ErrnoException
  if (err?.code === 'EACCES' || err?.code === 'EPERM') return 'permission denied'
  if (err?.code === 'ENOTDIR') return 'not a folder'
  return err?.code ?? (e instanceof Error ? e.message : String(e))
}
