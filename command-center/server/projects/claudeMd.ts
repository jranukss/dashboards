/**
 * A project folder's CLAUDE.md: whether it is there, reading it, creating it (T05.03, the New project dialog and the
 * Context tab's first save) and overwriting it (T05.05) with its own line endings, and refusing to overwrite a file
 * that changed on disk since it was read (R-PROJ-6). Writes only `<folder>/CLAUDE.md` (R-OS-61) and never runs git.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

/** The most text the app writes into a CLAUDE.md in one request, and the most it reads to edit. */
export const CLAUDE_MD_MAX_BYTES = 1_000_000

export type Eol = 'crlf' | 'lf'

/** A CLAUDE.md as the editor sees it: LF line breaks, no BOM, and what is needed to write it back the way it was. */
export interface ClaudeMdFile {
  text: string
  eol: Eol
  /** The file's modified time in ms, as `fs.stat` reports it; sent back as `expectMtime` on save. */
  mtime: number
}

export type OverwriteResult = { ok: true; mtime: number } | { ok: false; disk: ClaudeMdFile }

const BOM = String.fromCharCode(0xfeff)

/** The line ending a new file gets: CRLF on Windows, where this app runs, LF elsewhere. */
export function defaultEol(platform: NodeJS.Platform = process.platform): Eol {
  return platform === 'win32' ? 'crlf' : 'lf'
}

const target = (folder: string) => path.join(folder, 'CLAUDE.md')

/** `text` with every line break (LF, CRLF or a lone CR) as `eol`. */
function withEol(text: string, eol: Eol): string {
  const lf = text.replace(/\r\n?/g, '\n')
  return eol === 'crlf' ? lf.replaceAll('\n', '\r\n') : lf
}

/** Whether `<folder>/CLAUDE.md` exists and is a file (a folder of that name is not). */
export function hasClaudeMd(folder: string): Promise<boolean> {
  return fs.stat(target(folder)).then((s) => s.isFile(), () => false)
}

/** The file as the editor sees it, and whether it starts with a BOM. Rejects with EFBIG over the size limit. */
async function load(folder: string): Promise<ClaudeMdFile & { bom: boolean }> {
  const handle = await fs.open(target(folder), 'r')
  try {
    const { size, mtimeMs } = await handle.stat()
    if (size > CLAUDE_MD_MAX_BYTES) throw Object.assign(new Error('CLAUDE.md is over 1 MB'), { code: 'EFBIG' })
    const raw = await handle.readFile('utf8')
    const bom = raw.startsWith(BOM)
    const body = bom ? raw.slice(1) : raw
    const first = /\r?\n/.exec(body)?.[0]
    return { text: withEol(body, 'lf'), eol: first ? (first === '\n' ? 'lf' : 'crlf') : defaultEol(), mtime: mtimeMs, bom }
  } finally {
    await handle.close()
  }
}

/** Reads `<folder>/CLAUDE.md` for editing. The line ending is the first one in the file, the platform's when it has none. */
export async function readClaudeMd(folder: string): Promise<ClaudeMdFile> {
  const { text, eol, mtime } = await load(folder)
  return { text, eol, mtime }
}

/**
 * Writes `<folder>/CLAUDE.md` as UTF-8 with `eol` line breaks. Never replaces a file: rejects with EEXIST instead.
 * Answers the new file's mtime.
 */
export async function createClaudeMd(folder: string, text: string, eol: Eol = defaultEol()): Promise<number> {
  await fs.writeFile(target(folder), withEol(text, eol), { encoding: 'utf8', flag: 'wx' })
  return (await fs.stat(target(folder))).mtimeMs
}

/**
 * Replaces the file with `text` in the file's own line endings (and BOM, if it has one) when its mtime is still
 * `expectMtime`; otherwise writes nothing and answers what is on disk. A file that is gone is written again.
 * Rejects with the fs error when the file can't be read or written.
 */
export async function overwriteClaudeMd(folder: string, text: string, expectMtime: number): Promise<OverwriteResult> {
  let current: Awaited<ReturnType<typeof load>>
  try {
    current = await load(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return { ok: true, mtime: await createClaudeMd(folder, text) }
  }
  if (current.mtime !== expectMtime) return { ok: false, disk: { text: current.text, eol: current.eol, mtime: current.mtime } }
  await fs.writeFile(target(folder), (current.bom ? BOM : '') + withEol(text, current.eol), 'utf8')
  return { ok: true, mtime: (await fs.stat(target(folder))).mtimeMs }
}
