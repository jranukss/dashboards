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
import { newestBackups, pruneBackups, removeStaleTemps, writeBackup } from './backups.ts'
import { importV1 } from './importV1.ts'
import { StoreFormatError, isPocStore, migrate } from './migrate.ts'
import { createStoreWriter, hashText } from './persist.ts'
import { watchStoreFile } from './watch.ts'

export const STORE_FILE = 'cc-store.json'
export const BACKUPS_DIR = 'backups'
/** The POC's file. Read once on first start, never written (R-DATA-6). */
export const POC_FILE = 'store.json'

export interface StoreBackend {
  /**
   * The saved store, or undefined when there is none yet. On first start it imports the POC's
   * `store.json` when there is one. A corrupt file is replaced by the newest valid backup. Throws
   * when it can't be read and there is no backup.
   */
  load(): Promise<Store | undefined>
  /** Saves the whole store. */
  save(store: Store): Promise<void>
  /** Calls `onChange` with the new store whenever someone else changes it; returns the stop function. */
  watch(onChange: (store: Store) => void): () => void
}

/** The stored text as a schema-4 store, migrated if it is older (T02.03). A leading byte order mark is ignored (RFC 8259 §8.1). */
export function parseStore(text: string): Store {
  let raw: unknown
  try {
    raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch (e) {
    // V8's message can quote the text around the error, which may be Juan's notes: keep only where it is.
    const at = /\(line \d+ column \d+\)/.exec((e as Error).message)
    throw new StoreFormatError(`${STORE_FILE} is not valid JSON${at ? ` ${at[0]}` : ''}`)
  }
  return migrate(raw)
}

export interface FileBackendOptions {
  /** The clock for backup names and retention. */
  now?: () => Date
  /** Problems worth a line in the server log. Never given the store's contents. */
  log?: (message: string) => void
  /** The v1 data folder to copy once when `dataDir` has no store (T14.04). */
  v1Dir?: string
  /** The copy from `v1Dir` failed; the store starts empty. `reason` never quotes the file's content. */
  onImportFailed?: (failure: { from: string; reason: string }) => void
}

export function fileBackend(dataDir: string, { now = () => new Date(), log = console.warn, v1Dir, onImportFailed }: FileBackendOptions = {}): StoreBackend {
  const file = path.join(dataDir, STORE_FILE)
  const backups = path.join(dataDir, BACKUPS_DIR)
  assertInside(dataDir, file)
  assertInside(dataDir, backups)
  const writer = createStoreWriter(file)

  async function save(store: Store) {
    await fs.mkdir(dataDir, { recursive: true })
    const text = await writer.write(store)
    const at = now()
    try {
      await writeBackup(backups, text, at)
      await pruneBackups(backups, at, log)
    } catch (e) {
      log(`Command Center could not update the backups in ${backups}: ${(e as Error).message}`)
    }
  }

  /** First start: the POC's store.json becomes cc-store.json. store.json itself is only read. */
  async function importPoc(): Promise<Store | undefined> {
    const source = path.join(dataDir, POC_FILE)
    let raw: unknown
    try {
      raw = JSON.parse(await fs.readFile(source, 'utf8'))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') log(`${source} could not be imported: ${e instanceof SyntaxError ? 'not valid JSON' : (e as Error).message}. Starting empty.`)
      return undefined
    }
    if (!isPocStore(raw)) {
      log(`${source} is not a Command Center prototype store, so it was not imported.`)
      return undefined
    }
    const store = migrate(raw, now().getTime())
    store.meta.importedPocAt = now().getTime()
    await save(store)
    return store
  }

  /** First start: v1's store is copied in (T14.04). A store that can't be copied is reported and the app starts empty. */
  async function copyV1(): Promise<Store | undefined> {
    if (!v1Dir) return undefined
    let store: Store | undefined
    try {
      store = await importV1({ dataDir, v1Dir, parse: parseStore, now })
    } catch (e) {
      const reason = (e as Error).message
      log(`The v1 data in ${v1Dir} could not be copied: ${reason}. Starting empty.`)
      onImportFailed?.({ from: v1Dir, reason })
      return undefined
    }
    if (store) await save(store)
    return store
  }

  /** `cc-store.json` can't be read: keep it as `cc-store.corrupt-<time>.json` and go back to the newest valid backup. */
  async function recover(reason: Error): Promise<Store> {
    for (const name of await newestBackups(backups)) {
      let store: Store
      try {
        store = parseStore(await fs.readFile(path.join(backups, name), 'utf8'))
      } catch {
        continue
      }
      const kept = path.join(dataDir, `cc-store.corrupt-${now().toISOString().replace(/[:.]/g, '-')}.json`)
      await fs.rename(file, kept)
      log(`${file} could not be loaded (${reason.message}). Kept it as ${kept} and restored the backup ${name}.`)
      await save(store)
      return store
    }
    throw reason
  }

  return {
    async load() {
      await removeStaleTemps(dataDir, now(), log).catch(() => undefined)
      await removeStaleTemps(backups, now(), log).catch(() => undefined)
      let text: string
      try {
        text = await fs.readFile(file, 'utf8')
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return (await copyV1()) ?? importPoc()
        throw e
      }
      let store: Store
      try {
        store = parseStore(text)
      } catch (e) {
        if (!(e instanceof StoreFormatError)) throw e
        return recover(e)
      }
      writer.settle(hashText(text))
      return store
    },

    save,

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
