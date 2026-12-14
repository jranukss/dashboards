// Adapted from stablyai/orca (MIT), commit 521097c8, src/main/claude-accounts/profiles/setup/claude-profile-sharing.ts
/**
 * The two ways an account home shares a thing with System default's home (ADR-022 item 6, R-ACC-5): a folder becomes a link
 * to the default's folder, a file is copied. Both only read the default home; every write lands in the account's own home.
 */
import { lstat, mkdir, readFile, readdir, realpath, rmdir, stat, symlink, unlink } from 'node:fs/promises'
import path from 'node:path'
import { writeFileAtomic } from '../../host/files.ts'

export type Outcome = 'linked' | 'copied' | 'synced' | 'unchanged' | 'user-owned' | 'absent' | 'failed'

/** The error codes that mean the thing is simply not there. */
export const absent = (e: unknown) => ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException)?.code ?? '')

/** `lstat` of `file`, or undefined when nothing is there. */
export async function lstatIfPresent(file: string) {
  try {
    return await lstat(file)
  } catch (e) {
    if (absent(e)) return undefined
    throw e
  }
}

/**
 * Makes `target` a link to the folder `source`: a junction on Windows (no admin rights needed), a symlink elsewhere. A link that
 * already leads there is left; an empty folder is replaced by the link; a link elsewhere or a folder with things in it is the
 * account's own and is left alone.
 */
export async function linkDirectory(source: string, target: string, platform: NodeJS.Platform): Promise<Outcome> {
  let canonical: string
  try {
    canonical = await realpath(source)
  } catch (e) {
    if (absent(e)) return 'absent'
    throw e
  }
  const entry = await lstatIfPresent(target)
  if (entry?.isSymbolicLink()) {
    try {
      return (await realpath(target)) === canonical ? 'unchanged' : 'user-owned'
    } catch (e) {
      if (!absent(e)) throw e
      await unlink(target).catch(() => rmdir(target))
    }
  } else if (entry) {
    if (!entry.isDirectory() || (await readdir(target)).length > 0) return 'user-owned'
    await rmdir(target)
  }
  await mkdir(path.dirname(target), { recursive: true })
  // The link leads to the source path, not its real path, so a later change of Juan's own link is followed.
  await symlink(source, target, platform === 'win32' ? 'junction' : 'dir')
  return 'linked'
}

/** Copies the file `source` to `target`, or the text `render` makes of it; files are copied, not linked, because a save that renames over a link breaks it. */
export async function copyFileTo(source: string, target: string, render: (text: Buffer) => Buffer = (text) => text): Promise<Outcome> {
  let desired: Buffer
  try {
    desired = render(await readFile(source))
  } catch (e) {
    if (absent(e)) return 'absent'
    throw e
  }
  try {
    if ((await lstat(target)).isSymbolicLink()) return 'user-owned'
    if ((await readFile(target)).equals(desired)) return 'unchanged'
  } catch (e) {
    if (!absent(e)) throw e
  }
  await writeFileAtomic(target, desired)
  return 'copied'
}

/** Whether `file` is a regular file or a folder in the default home; a broken link is neither. */
export async function kindOf(file: string): Promise<'file' | 'folder' | undefined> {
  const s = await stat(file).catch((e) => (absent(e) ? undefined : Promise.reject(e)))
  return s?.isDirectory() ? 'folder' : s?.isFile() ? 'file' : undefined
}
