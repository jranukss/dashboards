/**
 * Finding the programs Command Center runs (R-OS-3): `PATH` first, then the places their installers
 * put them. A candidate counts only if it is an executable file, so a folder named `claude.exe` is
 * skipped. `CC_CLAUDE_BIN` replaces the lookup for `claude` (R-OS-4).
 */
import { accessSync, constants, lstatSync, statSync } from 'node:fs'
import path from 'node:path'
import { envVar, hostEnv } from './paths.ts'
import type { Stats } from 'node:fs'
import type { HostEnv } from './paths.ts'

/** `name` as the file to look for: on Windows, `claude` means `claude.exe`. */
function fileName(name: string, host: HostEnv): string {
  return host.platform === 'win32' && !path.win32.extname(name) ? `${name}.exe` : name
}

/** Where installers put `name`, after `PATH`. */
function installerDirs(file: string, host: HostEnv): string[] {
  const p = host.platform === 'win32' ? path.win32 : path.posix
  const base = p.parse(file).name.toLowerCase()
  if (base === 'claude') {
    const dirs = [p.join(host.home, '.local', 'bin'), p.join(host.home, '.claude', 'local')]
    return host.platform === 'win32' ? dirs : [...dirs, '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']
  }
  if (base === 'wt' && host.platform === 'win32') {
    const local = envVar(host, 'LOCALAPPDATA') ?? p.join(host.home, 'AppData', 'Local')
    return [p.join(local, 'Microsoft', 'WindowsApps')]
  }
  return []
}

/** The `PATH` folders, in order, without quotes or empty entries. */
export function pathDirs(host: HostEnv = hostEnv()): string[] {
  const delimiter = host.platform === 'win32' ? ';' : ':'
  return (envVar(host, 'PATH') ?? '')
    .split(delimiter)
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
}

/** Every folder searched for `name`, in search order: `PATH`, then the installer locations. */
export function executableSearchDirs(name: string, host: HostEnv = hostEnv()): string[] {
  const seen = new Set<string>()
  const key = (d: string) => (host.platform === 'win32' ? path.win32.normalize(d).toLowerCase() : path.posix.normalize(d))
  return [...pathDirs(host), ...installerDirs(fileName(name, host), host)].filter((d) => !seen.has(key(d)) && seen.add(key(d)))
}

/** The two stat calls isExecutableFile makes; tests stand in for an App Execution Alias with them. */
export interface FileStats {
  statSync: (file: string) => Pick<Stats, 'isFile'>
  lstatSync: (file: string) => Pick<Stats, 'isSymbolicLink'>
}

/**
 * True when `file` is something we may run. On Windows an App Execution Alias (how `wt.exe` is
 * installed) is a reparse point that `stat` refuses with EACCES, so a link `lstat` can see counts.
 */
export function isExecutableFile(file: string, host: HostEnv = hostEnv(), fs: FileStats = { statSync, lstatSync }): boolean {
  try {
    if (!fs.statSync(file).isFile()) return false
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (host.platform !== 'win32' || (code !== 'EACCES' && code !== 'EPERM')) return false
    try {
      if (!fs.lstatSync(file).isSymbolicLink()) return false
    } catch {
      return false
    }
  }
  if (host.platform === 'win32') return true
  if (host.platform === 'darwin' && file.split('/').some((part) => part.endsWith('.app'))) return false
  try {
    accessSync(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/** The full path of `name` (`claude`, `wt.exe`), or undefined when it is in none of the searched folders. */
export function findExecutable(name: string, host: HostEnv = hostEnv()): string | undefined {
  const file = fileName(name, host)
  const p = host.platform === 'win32' ? path.win32 : path.posix
  for (const dir of executableSearchDirs(name, host)) {
    const candidate = p.join(dir, file)
    if (isExecutableFile(candidate, host)) return candidate
  }
}

export interface ClaudeBin {
  /** The executable, or the place it was expected. Empty when it was looked for and not found. */
  path: string
  found: boolean
  /** `CC_CLAUDE_BIN` when that variable chose it. */
  setBy?: 'CC_CLAUDE_BIN'
}

/** The `claude` to run: `CC_CLAUDE_BIN` (a stub for tests, no fallback), else the R-OS-3 lookup. */
export function claudeBin(host: HostEnv = hostEnv()): ClaudeBin {
  const override = envVar(host, 'CC_CLAUDE_BIN')
  if (override) {
    const file = path.resolve(override)
    return { path: file, found: statFile(file), setBy: 'CC_CLAUDE_BIN' }
  }
  const found = findExecutable('claude', host)
  return { path: found ?? '', found: !!found }
}

/** A stub is a `.mjs` run with Node, so it only has to be a file, not executable. */
function statFile(file: string): boolean {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}
