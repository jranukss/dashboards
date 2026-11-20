/**
 * The one-time copy of v1's data into the app's own folder (TQ-011 = A, T14.04). It runs when the data
 * folder has no `cc-store.json` and a v1 store exists. The v1 folder is only read. The copy is a
 * file copy of `cc-store.json`, `conversations/` and `notebooks/`; hooks and logs stay behind.
 *
 * The untouched v1 file is also written to `backups/cc-store-v<schemaVersion>-before-v2-import.json`
 * before anything else, so the pre-migration data survives the first save (T15.01 QA finding).
 * Backup rotation only prunes `cc-store-<timestamp>.json`, so it never deletes that file.
 */
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Store } from '../../shared/model.ts'
import { writeFileAtomic } from '../host/files.ts'

const STORE_FILE = 'cc-store.json'
const BACKUPS_DIR = 'backups'
/** Folders copied beside the store. `hooks/` and `logs/` are not: the new folder writes its own. */
const COPIED_DIRS = ['conversations', 'notebooks'] as const

export interface ImportV1Options {
  /** The app's data folder. */
  dataDir: string
  /** The v1 data folder, read only. */
  v1Dir: string
  /** The store's text as a schema-5 store (migrates older ones); throws when it is not a store. */
  parse(text: string): Store
  now?: () => Date
}

const samePath = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

const exists = (file: string) => fs.stat(file).then((s) => s.isFile(), () => false)

/** `cc-store-v4-before-v2-import.json`: the version is the one the v1 file declares. */
export function preImportBackupName(text: string): string {
  let version: unknown
  try {
    version = (JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as { schemaVersion?: unknown }).schemaVersion
  } catch {
    // parse() has already accepted the text, so this cannot happen; the name still has to exist.
  }
  return `cc-store-v${typeof version === 'number' ? version : 'unknown'}-before-v2-import.json`
}

/**
 * Copies v1's store into `dataDir` and returns it, migrated and marked `meta.importedV1`; the caller
 * saves it. Resolves undefined when there is nothing to copy: no v1 store, or `v1Dir` is `dataDir`.
 * Rejects, with nothing written to `dataDir` for the store, when the v1 store cannot be opened or
 * a file cannot be copied; the next start then tries again.
 */
export async function importV1({ dataDir, v1Dir, parse, now = () => new Date() }: ImportV1Options): Promise<Store | undefined> {
  const source = path.join(path.resolve(v1Dir), STORE_FILE)
  if (samePath(path.resolve(v1Dir), path.resolve(dataDir)) || !(await exists(source))) return undefined
  const bytes = await fs.readFile(source)
  const text = bytes.toString('utf8')
  // Opened first: a store that cannot be opened is never copied (it would be loaded as the app's own).
  const store = parse(text)
  const sha256 = createHash('sha256').update(bytes).digest('hex')

  await fs.mkdir(path.join(dataDir, BACKUPS_DIR), { recursive: true })
  await writeFileAtomic(path.join(dataDir, BACKUPS_DIR, preImportBackupName(text)), bytes)
  for (const name of COPIED_DIRS) {
    const from = path.join(v1Dir, name)
    if (await fs.stat(from).then((s) => s.isDirectory(), () => false)) await fs.cp(from, path.join(dataDir, name), { recursive: true })
  }
  // Last: its presence is what says the copy is done.
  await writeFileAtomic(path.join(dataDir, STORE_FILE), bytes)

  store.meta.importedV1 = { from: path.resolve(v1Dir), at: now().getTime(), sha256 }
  return store
}
