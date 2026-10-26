/**
 * The one check every folder from the page or the data goes through (R-OS-10, R-OS-11, R-RUN-6),
 * how two folders compare (R-OS-12), and which folders are never projects (R-PROJ-2).
 */
import { constants, realpath } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const realpathNative = promisify(realpath.native)

export type FolderReason = 'missing' | 'not-folder' | 'cant-enter' | 'not-absolute'
export type FolderResult = { ok: true; path: string } | { ok: false; reason: FolderReason }

/**
 * The folder in canonical long form, or why it can't be used. Claude Code refuses to read files
 * under a Windows 8.3 short path (C:\Users\JUANRA~1\…), so the path always goes through
 * `realpath.native`. A relative path is refused, never resolved against the server's cwd.
 */
export async function resolveFolder(input: unknown): Promise<FolderResult> {
  if (typeof input !== 'string' || !isFullPath(input)) return { ok: false, reason: 'not-absolute' }
  try {
    if (!(await fs.stat(input)).isDirectory()) return { ok: false, reason: 'not-folder' }
    await fs.access(input, constants.X_OK)
    // X_OK is the same as F_OK on Windows; listing the folder is what really fails there.
    await (await fs.opendir(input)).close()
    return { ok: true, path: await realpathNative(input) }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return { ok: false, reason: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'cant-enter' }
  }
}

/** Absolute, and on Windows with a drive or a UNC share: `\foo` depends on the cwd's drive. */
function isFullPath(p: string): boolean {
  if (process.platform !== 'win32') return path.isAbsolute(p)
  return path.win32.isAbsolute(p) && /^([a-z]:[\\/]|[\\/]{2}[^\\/])/i.test(p)
}

/** Whether two resolved folders are the same: case-insensitive on Windows and macOS (R-OS-12). */
export function sameFolder(a: string, b: string, platform: NodeJS.Platform = process.platform): boolean {
  return folderKey(a, platform) === folderKey(b, platform)
}

/** Whether `folder` is `parent` or inside it, compared like `sameFolder`. */
export function isWithin(folder: string, parent: string, platform: NodeJS.Platform = process.platform): boolean {
  const f = folderKey(folder, platform)
  const p = folderKey(parent, platform)
  const sep = platform === 'win32' ? '\\' : '/'
  return f === p || f.startsWith(p.endsWith(sep) ? p : p + sep)
}

/** A folder normalized for comparison: one separator style, no trailing separator, case folded. */
function folderKey(folder: string, platform: NodeJS.Platform = process.platform): string {
  const p = platform === 'win32' ? path.win32 : path.posix
  let key = p.normalize(folder)
  // Keep the separator of a root ("C:\", "/"); drop any other trailing one.
  if (key.length > p.parse(key).root.length) key = key.replace(/[\\/]+$/, '')
  return platform === 'win32' || platform === 'darwin' ? key.toLowerCase() : key
}

const SCRATCH = /[\\/](appdata|temp|tmp|scratchpad)([\\/]|$)/i

/**
 * Why a resolved folder is not a project (R-PROJ-2), or undefined when it can be one: the home
 * folder itself is 'home'; temp, AppData, scratchpad and the app's own `excluded` data folders
 * are 'temp'.
 */
export function notProjectKind(folder: string, excluded: readonly string[]): 'home' | 'temp' | undefined {
  if (sameFolder(folder, os.homedir())) return 'home'
  if (SCRATCH.test(folder) || isWithin(folder, os.tmpdir()) || excluded.some((x) => isWithin(folder, x))) return 'temp'
}

/**
 * The app's own data folder as `notProjectKind` should exclude it: as configured plus its real form
 * when it exists. A short (8.3) or junction spelling of CC_DATA and the canonical folder being
 * checked would otherwise never compare equal. Covers conversations, notebooks, backups and logs.
 */
export async function appFolders(dataDir: string): Promise<string[]> {
  try {
    const real = await realpathNative(dataDir)
    return [dataDir, real]
  } catch {
    return [dataDir]
  }
}
