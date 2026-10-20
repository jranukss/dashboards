/**
 * Writing the store to disk (ADR-002, R-DATA-5): the whole file through `writeFileAtomic`, remembering
 * the content hash of our recent writes so the watcher can tell them from hand edits, and a debounced
 * save queue that never runs two writes at once.
 */
import { createHash } from 'node:crypto'
import type { Store } from '../../shared/model.ts'
import { writeFileAtomic } from '../host/files.ts'

export const SAVE_DELAY_MS = 50
/** A watcher event can arrive after the next write started, so a few recent hashes count as ours. */
const OWN_HASHES = 5

export const hashText = (text: string) => createHash('sha256').update(text).digest('hex')

export const serializeStore = (store: Store) => JSON.stringify(store, null, 1) + '\n'

export interface StoreWriter {
  /** Writes the whole store and returns the text written. */
  write(store: Store): Promise<string>
  /** Whether `hash` is the content of one of our recent writes. */
  isOwn(hash: string): boolean
}

export function createStoreWriter(file: string): StoreWriter {
  const recent: string[] = []
  return {
    async write(store) {
      const text = serializeStore(store)
      // Remembered before the rename, so the watcher never sees our file before it knows the hash.
      recent.push(hashText(text))
      if (recent.length > OWN_HASHES) recent.shift()
      await writeFileAtomic(file, text)
      return text
    },
    isOwn: (hash) => recent.includes(hash),
  }
}

export interface SaveQueue {
  /** Saves within `delayMs` of the first call; calls in between share that one save. */
  schedule(): void
  /** Starts a scheduled save now and waits for every save started so far. */
  flush(): Promise<void>
  /** Drops a scheduled save that has not started. */
  cancel(): void
}

/** `save` always writes the latest state, so coalescing calls loses nothing. Saves run one at a time. */
export function createSaveQueue(save: () => Promise<void>, onError: (error: unknown) => void, delayMs = SAVE_DELAY_MS): SaveQueue {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> = Promise.resolve()
  const run = () => {
    timer = undefined
    running = running.then(save).catch(onError)
  }
  return {
    schedule() {
      timer ??= setTimeout(run, delayMs)
    },
    flush() {
      if (timer) {
        clearTimeout(timer)
        run()
      }
      return running
    },
    cancel() {
      clearTimeout(timer)
      timer = undefined
    },
  }
}
