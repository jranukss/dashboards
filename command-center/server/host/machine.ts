/**
 * The machine report (R-OS-5, R-OS-6): every location Command Center depends on, resolved once when
 * the server starts. `recheck()` (Settings → Check again) re-runs only what can change without a
 * restart: the CLI lookup and whether the resolved folders can be read.
 */
import path from 'node:path'
import type { MachineReport, MachineRow } from '../../shared/machine.ts'
import type { HooksRecord, ImportedV1 } from '../../shared/model.ts'
import { REASON } from '../claude/hooks/install.ts'
import type { CliVersion } from '../claude/version.ts'
import { claudeBin, pathDirs } from './locate.ts'
import { claudeHome, dataFolder, envVar, hostEnv, probeFolder } from './paths.ts'
import { SHELL_PATH_ERROR } from './shellEnv.ts'
import type { HostEnv, Located } from './paths.ts'

/** One account's hooks, for the hooks row: the account's name and what the installer last did in its home (T21.04). */
export interface AccountHooks {
  accountId: string
  label: string
  record: HooksRecord | undefined
}

export interface Machine {
  /** The report from the last check. */
  machineReport(): MachineReport
  /** Checks again and returns the new report. */
  recheck(): MachineReport
}

/** Resolves the locations now, from `host`'s environment, which is not read again afterwards. */
export function createMachine(dataDir: string, host: HostEnv = hostEnv(), hooks: () => HooksRecord | undefined = () => undefined, calendar: () => MachineRow | undefined = () => undefined, version: () => CliVersion | undefined = () => undefined, imported: () => string | undefined = () => undefined, accounts: () => AccountHooks[] = () => []): Machine {
  const env = Object.freeze({ ...host.env })
  const frozen: HostEnv = { ...host, env }
  const home = claudeHome(frozen)
  const data = dataFolder(dataDir, frozen)
  const check = (): MachineReport => ({
    rows: [cliRow(frozen), homeRow(home), dataRow(data), ...pendingRows],
    checkedAt: new Date().toISOString(),
  })
  let report = check()
  // The hooks row is the installer's last result and the calendar row the last refresh; both change without a check.
  // The data row's note is the v1 copy, known once the store has opened.
  const current = (): MachineReport => {
    const record = hooks()
    const refreshed = calendar()
    const installed = version()
    const note = imported()
    const homes = accounts()
    const withVersion = installed && report.rows[0]?.state === 'found'
    if (!record && !refreshed && !withVersion && !note && !homes.length) return report
    const base = withVersion ? [report.rows[0]!, versionRow(installed), ...report.rows.slice(1)] : report.rows
    const rows = base.flatMap((row) =>
      row.id === 'hooks' && homes.length
        ? hooksRows(row, record, homes)
        : [row.id === 'hooks' && record ? hooksRow(row, record) : row.id === 'calendar' && refreshed ? refreshed : row.id === 'data' && note ? { ...row, note } : row],
    )
    return { ...report, rows }
  }
  return {
    machineReport: current,
    recheck: () => ((report = check()), current()),
  }
}

function cliRow(host: HostEnv): MachineRow {
  const row = cliLookup(host)
  // Main could not read the login shell's PATH (T14.08), so the lookup ran on the fallback locations.
  const shellError = envVar(host, SHELL_PATH_ERROR)
  return shellError && !row.setBy ? { ...row, reason: `${row.reason}. Couldn't read your shell's PATH: ${shellError}` } : row
}

function cliLookup(host: HostEnv): MachineRow {
  const bin = claudeBin(host)
  const row = { id: 'claude-cli', label: 'Claude CLI', path: bin.path, setBy: bin.setBy } as const
  if (bin.setBy) return { ...row, state: bin.found ? 'found' : 'not-found', reason: bin.found ? `Set by ${bin.setBy}` : `No file at ${bin.path}` }
  if (!bin.found) return { ...row, state: 'not-found', reason: 'Not on PATH or in ~/.local/bin or ~/.claude/local' }
  return { ...row, state: 'found', reason: onPath(bin.path, host) ? 'On PATH' : `In ${(host.platform === 'win32' ? path.win32 : path.posix).dirname(bin.path)}` }
}

/** The `claude --version` line (T15.02); the copy waits for TR-035's wording. */
function versionRow(version: CliVersion): MachineRow {
  const row = { id: 'claude-version', label: 'Claude Code version', path: '' } as const
  if (version.state === 'unreadable') return { ...row, state: 'cant-read', reason: "Couldn't read the Claude Code version." }
  if (version.state === 'old') return { ...row, state: 'cant-read', reason: `Claude Code ${version.version} is older than this app needs (${version.minimum}). Update Claude Code.` }
  return { ...row, state: 'found', reason: `Claude Code ${version.version}` }
}

function onPath(file: string, host: HostEnv): boolean {
  const p = host.platform === 'win32' ? path.win32 : path.posix
  const same = (a: string, b: string) => (host.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)
  const dir = p.normalize(p.dirname(file))
  return pathDirs(host).some((d) => same(p.normalize(d), dir))
}

function homeRow(home: Located): MachineRow {
  const probe = probeFolder(home.path)
  const reason = probe.state === 'found' ? (home.setBy ? `Set by ${home.setBy}` : 'The default, ~/.claude') : probe.reason
  return { id: 'claude-home', label: 'Claude CLI home', path: home.path, setBy: home.setBy, state: probe.state, reason }
}

/** The v1 copy that failed at this start: where from and why (never the file's content). */
export interface ImportFailure {
  from: string
  reason: string
}

const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** C-SET-3 after the one-time copy of v1's data, C-SET-4 when it failed; undefined when there was none. */
export function importNote(imported: ImportedV1 | undefined, failure: ImportFailure | undefined): string | undefined {
  if (imported) return `Copied from ${imported.from} on ${DATE.format(imported.at)}. That folder was not changed.`
  if (failure) return `Couldn't copy the v1 data from ${failure.from}: ${failure.reason.replace(/\.$/, '')}. Command Center started empty; the v1 folder was not changed.`
}

function dataRow(data: Located): MachineRow {
  const probe = probeFolder(data.path)
  const reason =
    probe.state === 'not-found' ? 'Not created yet; Command Center creates it on the first save' : probe.state === 'found' ? (data.setBy ? `Set by ${data.setBy}` : 'The default, data/ in the app folder') : probe.reason
  return { id: 'data', label: 'Command Center data', path: data.path, setBy: data.setBy, state: probe.state, reason }
}

function hooksRow(pending: MachineRow, record: HooksRecord): MachineRow {
  const row = { ...pending, path: record.path ?? '' }
  if (record.state === 'installed') return { ...row, state: 'found', reason: 'Installed' }
  if (record.state === 'removed') return { ...row, state: 'not-installed', reason: 'Removed; Install hooks adds them back' }
  const reason = record.reason ?? 'unknown reason'
  return record.reason === REASON.noHome ? { ...row, state: 'not-found', reason: `Not installed: ${reason}` } : { ...row, state: 'cant-read', reason: `Can't install: ${reason}` }
}

/** One hooks row per Claude home, named for its account, when there are accounts: System default's first (T21.04). */
function hooksRows(pending: MachineRow, system: HooksRecord | undefined, accounts: AccountHooks[]): MachineRow[] {
  const homes = [{ accountId: 'system', label: 'System default', record: system }, ...accounts]
  return homes.map(({ accountId, label, record }) => {
    const row = { ...pending, label: `${pending.label} · ${label}`, account: accountId }
    return record ? hooksRow(row, record) : row
  })
}

/** Filled by the calendar's last refresh (T09.04) and the hooks installer (T12.03). */
const pendingRows: MachineRow[] = [
  { id: 'calendar', label: 'Google Calendar', path: '', state: 'pending', reason: 'Not checked yet' },
  { id: 'hooks', label: 'Claude Code hooks', path: '', state: 'pending', reason: 'Not checked yet' },
]
