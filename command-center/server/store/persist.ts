/**
 * Writing the store to disk (ADR-002, R-DATA-5): the whole file through `writeFileAtomic`, knowing the
 * content hash the file should have now so the watcher can tell our writes from hand edits, and a
 * debounced save queue that never runs two writes at once.
 */
import { createHash } from 'node:crypto'
import type { Store } from '../../shared/model.ts'
import { writeFileAtomic } from '../host/files.ts'

export const SAVE_DELAY_MS = 50

export const hashText = (text: string) => createHash('sha256').update(text).digest('hex')

export const serializeStore = (store: Store) => JSON.stringify(store, null, 1) + '\n'

export interface StoreWriter {
  /** Writes the whole store and returns the text written. */
  write(store: Store): Promise<string>
  /**
   * Whether `hash` is what the file should hold now: our last finished write (or what was last
   * loaded, see `settle`), or the write in progress. Anything else, including an older write such as
   * a restored backup, is a change.
   */
  isExpected(hash: string): boolean
  /** Records content read from the file as what it holds now. */
  settle(hash: string): void
}

export function createStoreWriter(file: string): StoreWriter {
  let settled: string | undefined
  let pending: string | undefined
  return {
    async write(store) {
      const text = serializeStore(store)
      // Known before the rename, so the watcher never sees our file before it knows the hash.
      const hash = hashText(text)
      pending = hash
      try {
        await writeFileAtomic(file, text)
        settled = hash
      } finally {
        pending = undefined
      }
      return text
    },
    isExpected: (hash) => hash === settled || hash === pending,
    settle(hash) {
      settled = hash
    },
  }
}

export interface SaveQueue {
  /** Saves within `delayMs` of the first call; calls in between share that one save. */
  schedule(): void
  /** Starts a scheduled save now and waits for every save started so far. */
  flush(): Promise<void>
  /** Drops a scheduled save that has not started. */
  cancel(): void
  /** Whether a save is writing, or about to once the one before it finishes. */
  saving(): boolean
}

/** `save` always writes the latest state, so coalescing calls loses nothing. Saves run one at a time. */
export function createSaveQueue(save: () => Promise<void>, onError: (error: unknown) => void, delayMs = SAVE_DELAY_MS): SaveQueue {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> = Promise.resolve()
  let active = 0
  const run = () => {
    timer = undefined
    active++
    running = running
      .then(save)
      .catch(onError)
      .finally(() => void active--)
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
    saving: () => active > 0,
  }
}
