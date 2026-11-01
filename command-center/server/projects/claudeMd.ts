/**
 * A project folder's CLAUDE.md: whether it is there, and creating it. The dialog's instructions are the
 * first write (T05.03); the editor (T05.05) builds on this module. Writes only `<folder>/CLAUDE.md` (R-OS-61).
 */
import fs from 'node:fs/promises'
import path from 'node:path'

/** The most text the app writes into a CLAUDE.md in one request. */
export const CLAUDE_MD_MAX_BYTES = 1_000_000

/** Whether `<folder>/CLAUDE.md` exists and is a file (a folder of that name is not). */
export function hasClaudeMd(folder: string): Promise<boolean> {
  return fs.stat(path.join(folder, 'CLAUDE.md')).then((s) => s.isFile(), () => false)
}

/** Writes `<folder>/CLAUDE.md` as UTF-8 exactly as given. Never replaces a file: rejects with EEXIST instead. */
export async function createClaudeMd(folder: string, text: string): Promise<void> {
  await fs.writeFile(path.join(folder, 'CLAUDE.md'), text, { encoding: 'utf8', flag: 'wx' })
}
