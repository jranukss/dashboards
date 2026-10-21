/**
 * Where the store lives (ADR-002). `StoreBackend` keeps the rest of server/store/ independent of the
 * file, so a later move to SQLite or a hosted store stays in this folder (architecture §3). v1 has one
 * implementation: `data/cc-store.json`, written atomically, backed up on every save, and watched for
 * hand edits.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Store } from '../../shared/model.ts'
import { assertInside } from '../host/files.ts'
import { pruneBackups, writeBackup } from './backups.ts'
import { createStoreWriter, hashText } from './persist.ts'
import { watchStoreFile } from './watch.ts'

export const STORE_FILE = 'cc-store.json'
export const BACKUPS_DIR = 'backups'

export interface StoreBackend {
  /** The saved store, or undefined when there is none yet. Throws when it can't be read. */
  load(): Promise<Store | undefined>
  /** Saves the whole store. */
  save(store: Store): Promise<void>
  /** Calls `onChange` with the new store whenever someone else changes it; returns the stop function. */
  watch(onChange: (store: Store) => void): () => void
}

/**
 * The stored text as a schema-4 store. T02.03 replaces this with `migrate()`, which also opens older
 * files; until then anything else is refused rather than overwritten.
 */
export function parseStore(text: string): Store {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    // V8's message can quote the text around the error, which may be Juan's notes: keep only where it is.
    const at = /\(line \d+ column \d+\)/.exec((e as Error).message)
    throw new Error(`${STORE_FILE} is not valid JSON${at ? ` ${at[0]}` : ''}`)
  }
  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || version !== 4)
    throw new Error(`${STORE_FILE} is not a schema-4 store (schemaVersion ${JSON.stringify(version)})`)
  return raw as Store
}

export interface FileBackendOptions {
  /** The clock for backup names and retention. */
  now?: () => Date
  /** Problems worth a line in the server log. Never given the store's contents. */
  log?: (message: string) => void
}

export function fileBackend(dataDir: string, { now = () => new Date(), log = console.warn }: FileBackendOptions = {}): StoreBackend {
  const file = path.join(dataDir, STORE_FILE)
  const backups = path.join(dataDir, BACKUPS_DIR)
  assertInside(dataDir, file)
  assertInside(dataDir, backups)
  const writer = createStoreWriter(file)

  return {
    async load() {
      let text: string
      try {
        text = await fs.readFile(file, 'utf8')
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined
        throw e
      }
      const store = parseStore(text)
      writer.settle(hashText(text))
      return store
    },

    async save(store) {
      await fs.mkdir(dataDir, { recursive: true })
      const text = await writer.write(store)
      const at = now()
      try {
        await writeBackup(backups, text, at)
        await pruneBackups(backups, at)
      } catch (e) {
        log(`Command Center could not update the backups in ${backups}: ${(e as Error).message}`)
      }
    },

    watch(onChange) {
      return watchStoreFile(file, {
        isKnown: (hash) => writer.isExpected(hash),
        onChange(text, hash) {
          let store: Store
          try {
            store = parseStore(text)
          } catch (e) {
            log(`${file} changed on disk but was not loaded: ${(e as Error).message}. Keeping the data in memory.`)
            return
          }
          // The edit is what the file holds now, so a second event for it doesn't reload again.
          writer.settle(hash)
          onChange(store)
        },
        onError: (e) => log(`Command Center stopped watching ${file}: ${e.message}`),
      })
    },
  }
}
