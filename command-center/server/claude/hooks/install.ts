/**
 * Adds Command Center's hook entries to Claude Code's user settings file, and removes only those
 * (R-CL-27, the R-DATA-2 exception, flows/install-claude-hooks.md, ADR-009). An entry is ours only
 * when its command contains MARKER. Every other key, hook and entry is carried through as parsed;
 * the original is backed up before any change, the write is atomic, and nothing is written when
 * the file is not valid JSON, is not writable, or changed while we worked.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { isoDate } from '../../../shared/dates.ts'
import { REASON } from '../../../shared/hooksReason.ts'
import type { HooksRecord } from '../../../shared/model.ts'
import { writeFileAtomic } from '../../host/files.ts'
import { HOOK_SCRIPT } from './script.ts'

export const MARKER = '--command-center-hook'
export const HOOK_EVENTS = ['SessionStart', 'Stop', 'Notification', 'UserPromptSubmit'] as const
/** Claude's own limit for a hook, in seconds; the script itself exits well before it. */
const HOOK_TIMEOUT = 10

export { REASON }

export interface HooksPlace {
  /** Claude CLI's home, where settings.json lives (R-OS-1). */
  claudeHome: string
  /** Command Center's data folder: the script, the secret and the backups go here. */
  dataDir: string
  now?: number
  /** The node that runs the script, default the one running Command Center. */
  node?: string
  /** `node` is the app's executable, which runs the script as Node only with `ELECTRON_RUN_AS_NODE=1` (T14.06). Default: this process is Electron's. */
  app?: boolean
}

export interface InstallOptions extends HooksPlace {
  /** The port the server listens on, written to the script's config. */
  port: number
  /** The record of the last run, for what Command Center created before. */
  previous?: HooksRecord
}

export const settingsFile = (claudeHome: string) => path.join(claudeHome, 'settings.json')
export const hooksDir = (dataDir: string) => path.join(dataDir, 'hooks')
export const scriptFile = (dataDir: string) => path.join(hooksDir(dataDir), 'cc-hook.mjs')
export const configFile = (dataDir: string) => path.join(hooksDir(dataDir), 'config.json')

class Refusal extends Error {}
const refuse = (reason: string): never => {
  throw new Refusal(reason)
}

/**
 * Double-quotes `file` for Git Bash, which parses the hook command (ADR-009, spike T12.02). Inside double
 * quotes bash still expands `$` and a backtick, and reads `\` as an escape before `$`, a backtick,
 * another `\` and the closing quote: each of those gets a backslash. A `"` or a line break cannot be
 * quoted safely, so the path is refused.
 */
function quote(file: string): string {
  if (/["\r\n]/.test(file)) refuse(REASON.unwritable)
  return `"${file.replace(/\\(?=[\\$`]|$)|[$`]/g, (m) => (m === '\\' ? '\\\\' : `\\${m}`))}"`
}

/** The command of one hook entry: `"<node>" "<script>" --command-center-hook`, with `ELECTRON_RUN_AS_NODE=1 ` before it for the app's executable (sh syntax: Git Bash and macOS). */
export function hookCommand(nodePath: string, scriptPath: string, app = false): string {
  return `${app ? 'ELECTRON_RUN_AS_NODE=1 ' : ''}${quote(nodePath)} ${quote(scriptPath)} ${MARKER}`
}

/** The command this process would install: the app's executable when it is Electron's, else node. */
export function currentCommand(place: HooksPlace): string {
  return hookCommand(place.node ?? process.execPath, scriptFile(place.dataDir), inApp(place))
}

/** Whether `place` hooks run through the app's executable. */
export const inApp = (place: Pick<HooksPlace, 'app'>): boolean => place.app ?? Boolean(process.versions.electron)

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isOurs = (hook: unknown) => isRecord(hook) && typeof hook.command === 'string' && hook.command.includes(MARKER)

/** What Command Center created in a settings object, to remember for the removal. */
type Created = { hooks: boolean; events: string[] }

/** `list` without our hooks: an entry that held only ours goes, one that mixed ours with others keeps the others. `at` is where the first of ours was. */
function withoutOurs(list: unknown[]): { kept: unknown[]; at: number } {
  const kept: unknown[] = []
  let at = -1
  for (const entry of list) {
    if (!isRecord(entry) || !Array.isArray(entry.hooks) || !entry.hooks.some(isOurs)) {
      kept.push(entry)
      continue
    }
    if (at < 0) at = kept.length
    const others = entry.hooks.filter((h) => !isOurs(h))
    if (others.length) kept.push({ ...entry, hooks: others })
  }
  return { kept, at }
}

function addOurs(settings: Json, command: string, created: Created): void {
  const entry = { matcher: '', hooks: [{ type: 'command', command, timeout: HOOK_TIMEOUT }] }
  if (settings.hooks === undefined) {
    settings.hooks = {}
    created.hooks = true
  }
  const hooks = settings.hooks
  if (!isRecord(hooks)) return refuse(REASON.shape)
  for (const event of HOOK_EVENTS) {
    const list = hooks[event]
    if (list === undefined) {
      hooks[event] = [entry]
      if (!created.events.includes(event)) created.events.push(event)
    } else if (!Array.isArray(list)) {
      refuse(REASON.shape)
    } else {
      const { kept, at } = withoutOurs(list)
      kept.splice(at < 0 ? kept.length : at, 0, entry)
      hooks[event] = kept
    }
  }
}

/** Sets the command of each of our hooks that has another one, where it stands. Adds nothing, and touches no other field. */
function recommand(settings: Json, command: string): void {
  const hooks = settings.hooks
  if (hooks === undefined) return
  if (!isRecord(hooks)) return refuse(REASON.shape)
  for (const event of HOOK_EVENTS) {
    const list = hooks[event]
    if (list === undefined) continue
    if (!Array.isArray(list)) return refuse(REASON.shape)
    for (const entry of list) {
      if (!isRecord(entry) || !Array.isArray(entry.hooks)) continue
      entry.hooks = entry.hooks.map((h) => (isOurs(h) && (h as Json).command !== command ? { ...(h as Json), command } : h))
    }
  }
}

function removeOurs(settings: Json, created: Created | undefined): void {
  const hooks = settings.hooks
  if (hooks === undefined) return
  if (!isRecord(hooks)) return refuse(REASON.shape)
  for (const event of HOOK_EVENTS) {
    const list = hooks[event]
    if (list === undefined) continue
    if (!Array.isArray(list)) return refuse(REASON.shape)
    const { kept, at } = withoutOurs(list)
    if (at < 0) continue
    if (kept.length === 0 && created?.events.includes(event)) delete hooks[event]
    else hooks[event] = kept
  }
  if (Object.keys(hooks).length === 0 && created?.hooks) delete settings.hooks
}

/** The file as it was read, kept as bytes so the backup is exact. */
interface Original {
  bytes: Buffer
  mtimeMs: number
  size: number
}

async function readOriginal(file: string): Promise<Original | undefined> {
  try {
    const before = await fs.stat(file)
    return { bytes: await fs.readFile(file), mtimeMs: before.mtimeMs, size: before.size }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    return refuse(REASON.unwritable)
  }
}

/** The settings and the way the file is written: its indent, line ends and final newline, or two spaces and "\n" for a new file. */
function parse(original: Original | undefined): { settings: Json; format: (settings: Json) => string } {
  if (!original) return { settings: {}, format: (s) => JSON.stringify(s, null, 2) + '\n' }
  const text = original.bytes.toString('utf8')
  const bom = text.startsWith('﻿') ? '﻿' : ''
  const body = text.slice(bom.length)
  let settings: unknown
  try {
    settings = JSON.parse(body)
  } catch {
    return refuse(REASON.invalid)
  }
  if (!isRecord(settings)) return refuse(REASON.shape)
  const indent = /^([ \t]+)\S/m.exec(body)?.[1] ?? '  '
  const eol = body.includes('\r\n') ? '\r\n' : '\n'
  const final = /\n$/.test(body) ? eol : ''
  return { settings, format: (s) => bom + JSON.stringify(s, null, indent).replaceAll('\n', eol) + final }
}

/** Copies the original to `data/backups/claude-settings-<date>.json`, `-2`, `-3` and so on when the day's name is taken. */
async function backUp(dataDir: string, original: Original, now: number): Promise<void> {
  const dir = path.join(dataDir, 'backups')
  await fs.mkdir(dir, { recursive: true })
  const stem = `claude-settings-${isoDate(new Date(now))}`
  let name = `${stem}.json`
  for (let n = 2; existsSync(path.join(dir, name)); n++) name = `${stem}-${n}.json`
  await writeFileAtomic(path.join(dir, name), original.bytes)
}

/**
 * Applies `change` to the settings file and writes the result: read, parse, change, back up, and
 * write only if the file is still as it was read. Nothing is written when the text would not change,
 * and a missing file is only created when `create` is set.
 * `beforeWrite` runs once the change is known to be valid and before the file is touched, even when the text stays the same.
 */
async function edit(place: HooksPlace, change: (settings: Json) => void, create: boolean, beforeWrite: () => Promise<void> = async () => {}): Promise<string> {
  const file = settingsFile(place.claudeHome)
  const original = await readOriginal(file)
  if (!original && create && !(await fs.stat(place.claudeHome).then((s) => s.isDirectory(), () => false))) refuse(REASON.noHome)
  const { settings, format } = parse(original)
  change(settings)
  const next = format(settings)
  const unchanged = original ? next === original.bytes.toString('utf8') : !create
  try {
    await beforeWrite()
    if (original && !unchanged) await backUp(place.dataDir, original, place.now ?? Date.now())
  } catch {
    refuse(REASON.unwritable)
  }
  if (unchanged) return file
  const now = await readOriginal(file)
  if (original ? now?.mtimeMs !== original.mtimeMs || now.size !== original.size : now) refuse(REASON.changed)
  try {
    await writeFileAtomic(file, next)
  } catch {
    refuse(REASON.unwritable)
  }
  return file
}

/** The secret and the port the script reads. The token is made once and kept across restarts. */
async function writeConfig(dataDir: string, port: number): Promise<void> {
  let token: unknown
  try {
    token = (JSON.parse(await fs.readFile(configFile(dataDir), 'utf8')) as Json).token
  } catch {
    token = undefined
  }
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) token = randomBytes(32).toString('hex')
  await writeFileAtomic(configFile(dataDir), JSON.stringify({ port, token }) + '\n')
}

/** The script and its config, under `data/hooks/`; a start rewrites them so the port and the script are current. */
export async function writeSupport(dataDir: string, port: number): Promise<void> {
  await fs.mkdir(hooksDir(dataDir), { recursive: true })
  await writeFileAtomic(scriptFile(dataDir), HOOK_SCRIPT)
  await writeConfig(dataDir, port)
}

const failed = (reason: string, now: number, previous?: HooksRecord): HooksRecord => ({
  state: 'failed',
  at: now,
  reason,
  ...(previous?.created && { created: previous.created }),
})

/**
 * Adds our entry to each of the four events, replacing ours that are already there, and writes the
 * script and its config. Returns the record to keep: installed, or failed with the reason.
 */
export async function install(options: InstallOptions): Promise<HooksRecord> {
  const now = options.now ?? Date.now()
  const created: Created = { hooks: options.previous?.created?.hooks ?? false, events: [...(options.previous?.created?.events ?? [])] }
  try {
    const command = currentCommand(options)
    const file = await edit(options, (settings) => addOurs(settings, command, created), true, () => writeSupport(options.dataDir, options.port))
    return { state: 'installed', at: now, path: file, ...(created.hooks || created.events.length ? { created } : {}) }
  } catch (e) {
    if (e instanceof Refusal) return failed(e.message, now, options.previous)
    throw e
  }
}

/**
 * Takes only our entries out of one settings file and gives back the `removed` record. Containers we created
 * are removed once empty; others stay as they were. A failure changes nothing and gives back a `failed`
 * record. The secret stays: with several homes it goes when the last one is clean (`removeConfig`).
 */
export async function removeEntries(options: HooksPlace & { previous?: HooksRecord }): Promise<HooksRecord> {
  const now = options.now ?? Date.now()
  try {
    const file = await edit(options, (settings) => removeOurs(settings, options.previous?.created), false)
    return { state: 'removed', at: now, path: file }
  } catch (e) {
    if (e instanceof Refusal) return failed(e.message, now, options.previous)
    throw e
  }
}

/** Deletes the secret, which closes the hook endpoint. Gives back the reason when it could not. */
export async function removeConfig(dataDir: string): Promise<string | undefined> {
  try {
    await fs.rm(configFile(dataDir), { force: true })
  } catch {
    return REASON.unwritable
  }
}

/** `removeEntries` for the one home, then the secret is deleted. */
export async function remove(options: HooksPlace & { previous?: HooksRecord }): Promise<HooksRecord> {
  const record = await removeEntries(options)
  if (record.state !== 'removed') return record
  const reason = await removeConfig(options.dataDir)
  return reason ? failed(reason, options.now ?? Date.now(), options.previous) : record
}

/**
 * Brings the command of our entries up to date when the app moved or the data folder changed (T14.06), in
 * place and with the same backup, atomic write and mtime check as an install. Adds nothing. A missing file
 * is left missing. Gives back the reason when it could not.
 */
export async function refreshCommand(place: HooksPlace): Promise<string | undefined> {
  try {
    const command = currentCommand(place)
    await edit(place, (settings) => recommand(settings, command), false)
    return undefined
  } catch (e) {
    if (e instanceof Refusal) return e.message
    throw e
  }
}
