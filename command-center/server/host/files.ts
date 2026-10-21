/**
 * Safe file access: reading large files only from the start or the end (R-OS-50, R-OS-52), atomic
 * writes (R-OS-60, R-DATA-5), and the check that keeps every write where it belongs (R-OS-61).
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { isWithin, sameFolder } from './folders.ts'

const NL = 0x0a

/**
 * The complete lines in the first `bytes` of a file. A line is complete only when its "\n" was
 * read, so the line cut at `bytes`, and a last line the writer has not finished, are left out;
 * a caller polling the file gets that line on a later read. "\r" is stripped and blank lines are
 * dropped. Lines are split on bytes before decoding, so no UTF-8 character is ever cut in half.
 */
export async function readHead(file: string, bytes: number): Promise<string[]> {
  const buf = await readAt(file, 0, bytes)
  return completeLines(buf, 0)
}

/**
 * The complete lines in the last `bytes` of a file. The line cut at the start is left out unless
 * the read starts at byte 0 or right after a "\n", and a last line the writer has not finished
 * (no "\n" yet) is left out too; a caller polling the file gets it on a later read. "\r" is
 * stripped, blank lines are dropped, and no UTF-8 character is ever cut in half.
 */
export async function readTail(file: string, bytes: number): Promise<string[]> {
  const { size } = await fs.stat(file)
  // One byte more than asked for, to see whether the cut falls right after a newline.
  const start = Math.max(0, size - bytes - 1)
  const buf = await readAt(file, start, size - start)
  if (start === 0 && size <= bytes) return completeLines(buf, 0)
  // buf[0] is the byte before the cut: start the first line after the first newline from there.
  const first = buf.indexOf(NL)
  return first < 0 ? [] : completeLines(buf, first + 1)
}

async function readAt(file: string, position: number, length: number): Promise<Buffer> {
  const handle = await fs.open(file, 'r')
  try {
    const buf = Buffer.alloc(length)
    const { bytesRead } = await handle.read(buf, 0, length, position)
    return buf.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

/** The "\n"-terminated lines of `buf` from `from`, decoded, without "\r" or blank lines. */
function completeLines(buf: Buffer, from: number): string[] {
  const lines: string[] = []
  for (let end = buf.indexOf(NL, from); end >= 0; from = end + 1, end = buf.indexOf(NL, from)) {
    const line = buf.toString('utf8', from, buf[end - 1] === 0x0d && end > from ? end - 1 : end)
    if (line.trim()) lines.push(line)
  }
  return lines
}

let tempCount = 0
// About 1 s in all: antivirus, the indexer or a slow reader can hold the file that long (T01.09).
const RENAME_RETRY_MS = [10, 20, 40, 80, 160, 320, 400]

/**
 * Writes `data` to `file` so a crash never leaves it half written: into `<file>.<pid>.<n>.tmp`,
 * flushed to disk, then renamed over `file`. Every write has its own temp name, so parallel writes
 * never share one. Windows refuses a rename while another rename or a reader holds the file, so
 * a failed rename is retried after each delay in RENAME_RETRY_MS; the temp file is removed whenever
 * the write fails.
 */
export async function writeFileAtomic(file: string, data: string | Uint8Array): Promise<void> {
  const temp = `${file}.${process.pid}.${++tempCount}.tmp`
  try {
    const handle = await fs.open(temp, 'wx')
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await renameWithRetry(temp, file)
  } catch (error) {
    await fs.rm(temp, { force: true })
    throw error
  }
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fs.rename(from, to)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const busy = code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'
      if (!busy || attempt >= RENAME_RETRY_MS.length) throw error
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_MS[attempt]))
    }
  }
}

/**
 * Throws unless `target` is strictly inside `root` (R-OS-61): writes go under `data/`, or to
 * `CLAUDE.md` in a folder that passed `resolveFolder`. The check is on the path as written, with
 * `..` resolved and case ignored on Windows and macOS; a relative `target` is refused.
 */
export function assertInside(root: string, target: string): void {
  const inside = path.resolve(target)
  const folder = path.resolve(root)
  if (!path.isAbsolute(target) || sameFolder(inside, folder) || !isWithin(inside, folder))
    throw new Error(`Refusing to write ${target}: it is outside ${root}`)
}
