/**
 * Noticing hand edits of the store file (R-DATA-3, ADR-002). The folder is watched rather than the
 * file, because an atomic write replaces the file and a watch on the old one would go quiet. Events
 * are gathered for a moment (Windows reports one write as several), then the file is read and hashed;
 * a hash the caller expects (our last write, the one in progress, or what we last loaded) is not a change.
 */
import { watch as fsWatch, promises as fs } from 'node:fs'
import path from 'node:path'
import { hashText } from './persist.ts'

export const SETTLE_MS = 30

export interface WatchOptions {
  /** True for what the file should hold now: our own write, or what we last loaded. */
  isKnown(hash: string): boolean
  onChange(text: string, hash: string): void
  /** The watch itself failed (the folder was removed, for example). */
  onError?(error: Error): void
  settleMs?: number
}

/** Watches `file` until the returned function is called. Never keeps the process alive. */
export function watchStoreFile(file: string, { isKnown, onChange, onError, settleMs = SETTLE_MS }: WatchOptions): () => void {
  const name = path.basename(file).toLowerCase()
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false

  const check = async () => {
    timer = undefined
    let text: string
    try {
      text = await fs.readFile(file, 'utf8')
    } catch {
      return // removed or mid-rename; the next event reads it again
    }
    const hash = hashText(text)
    if (!closed && !isKnown(hash)) onChange(text, hash)
  }

  const watcher = fsWatch(path.dirname(file), { persistent: false }, (_event, filename) => {
    if (filename && filename.toLowerCase() !== name) return
    clearTimeout(timer)
    timer = setTimeout(() => void check(), settleMs)
  })
  watcher.on('error', (error) => onError?.(error))

  return () => {
    closed = true
    clearTimeout(timer)
    watcher.close()
  }
}
