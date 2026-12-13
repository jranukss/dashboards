/**
 * The named fixture stores (T02.08, R-Q-3): `default`, `empty`, `big` and `accounts` in `stores/`. They are
 * old-schema stores (`accounts` is schema 6) with placeholders that are resolved once, when a run starts:
 *
 * - `{{TODAY+n}}`, `{{TODAY-n}}`: the local date n days from today (YYYY-MM-DD)
 * - `{{TODAY+n@HH:MM}}`: that day at that local time, in epoch milliseconds
 * - `{{NOW+n<s|m|h|d>}}`: now plus or minus n seconds, minutes, hours or days, in epoch milliseconds
 * - `{{CYCLE}}`, `{{CYCLE-n}}`: the weekly sync due day of this week, or n weeks before
 * - `{{SANDBOX}}`: inside a longer string, the sandbox folder; its project folders are created
 * - `{{SANDBOX_MISSING}}`: a path inside the sandbox that is never created
 *
 * Nothing here reads or writes anything outside the folders it is given.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Store } from '../../shared/model.ts'
import { isoDate, weekOf } from '../../shared/dates.ts'

export const STORES_DIR = path.join(import.meta.dirname, 'stores')
export const STORE_NAMES = ['default', 'empty', 'big', 'accounts'] as const
export type StoreName = (typeof STORE_NAMES)[number]
export const isStoreName = (name: unknown): name is StoreName => STORE_NAMES.includes(name as StoreName)

/** Files a project's folder holds, by project id and file name. `default`'s Dashboards folder has a CRLF CLAUDE.md. */
const FOLDER_FILES: Record<string, Record<string, string>> = {
  'p-dashboards': { 'CLAUDE.md': '# Dashboards\r\n\r\nA fixture project.\r\n\r\n- Keep charts readable.\r\n- Use the shared colours.\r\n' },
}
const MISSING_DIR = 'missing'
const UNITS: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }

const localDay = (now: Date, days: number, hours = 0, minutes = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hours, minutes)

function resolveValue(text: string, now: Date, sandbox: string): unknown {
  let m = /^\{\{NOW(?:([+-]\d+)([smhd]))?\}\}$/.exec(text)
  if (m) return now.getTime() + (m[1] ? Number(m[1]) * UNITS[m[2]] : 0)
  m = /^\{\{TODAY([+-]\d+)?(?:@(\d\d):(\d\d))?\}\}$/.exec(text)
  if (m) {
    const days = Number(m[1] ?? 0)
    return m[2] === undefined ? isoDate(localDay(now, days)) : localDay(now, days, Number(m[2]), Number(m[3])).getTime()
  }
  m = /^\{\{CYCLE([+-]\d+)?\}\}$/.exec(text)
  if (m) {
    const [y, mo, d] = weekOf(now).due.split('-').map(Number)
    return isoDate(new Date(y, mo - 1, d + 7 * Number(m[1] ?? 0)))
  }
  if (text.includes('{{SANDBOX')) {
    const paths = text.replaceAll('{{SANDBOX_MISSING}}', path.join(sandbox, MISSING_DIR)).replaceAll('{{SANDBOX}}', sandbox)
    if (!paths.includes('{{')) return path.normalize(paths)
  }
  if (text.includes('{{')) throw new Error(`Unknown fixture placeholder in "${text.slice(0, 60)}"`)
  return text
}

/** `value` with every placeholder resolved against `now` and the `sandbox` folder. Throws on an unknown one. */
export function resolvePlaceholders<T>(value: T, now: Date, sandbox: string): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return resolveValue(v, now, sandbox)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  return walk(value) as T
}

/** The named store as the file holds it, placeholders and all. */
export const readFixtureStore = (name: StoreName): unknown => JSON.parse(readFileSync(path.join(STORES_DIR, `${name}.json`), 'utf8'))

/**
 * The named store, resolved. Creates the folders its projects point at inside `sandbox` (not the
 * missing one) and the files they hold.
 */
export function loadFixtureStore(name: StoreName, sandbox: string, now: Date = new Date()): Store {
  const store = resolvePlaceholders(readFixtureStore(name) as Store, now, sandbox)
  const missing = path.join(sandbox, MISSING_DIR) + path.sep
  for (const project of store.projects) {
    if (!project.folder.startsWith(sandbox + path.sep) || project.folder.startsWith(missing)) continue
    mkdirSync(project.folder, { recursive: true })
    for (const [file, text] of Object.entries(FOLDER_FILES[project.id] ?? {})) writeFileSync(path.join(project.folder, file), text)
  }
  return store
}

/** Writes the resolved named store as `cc-store.json` in `dataDir`, ready for the server's first start. */
export function installFixtureStore(name: StoreName, dataDir: string, sandbox: string, now: Date = new Date()): Store {
  const store = loadFixtureStore(name, sandbox, now)
  writeFileSync(path.join(dataDir, 'cc-store.json'), JSON.stringify(store, null, 1) + '\n')
  return store
}
