/**
 * Bringing a running terminal session to the front (R-OS-41, Windows): from the session's pid, walk up the parent processes
 * to the first one with a window (skipping the Claude desktop app and Explorer), restore it if minimized, then focus it with
 * the transient Alt key press Windows requires before a background process may change focus. PowerShell runs through
 * `-EncodedCommand` (no quoting), 8 s timeout. Any failure answers false and the caller opens the usual way.
 * With `CC_OPENER_LOG` set, `{target: 'focus', pid}` is appended to that file instead and nothing is touched (R-Q-3).
 */
import { execFile } from 'node:child_process'
import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { envVar, hostEnv } from './paths.ts'
import type { HostEnv } from './paths.ts'

export const FOCUS_TIMEOUT_MS = 8000

export interface ProcessInfo {
  pid: number
  ppid: number
  name: string
  path?: string
  /** The main window handle, when the process has a window. */
  hwnd?: number
}

export interface WindowFocusOptions {
  host?: HostEnv
  /** Runs a PowerShell script and resolves to its output, or undefined when it failed; tests replace it. */
  run?: (script: string, host: HostEnv) => Promise<string | undefined>
}

const DESKTOP_APP = /AnthropicClaude|WindowsApps|\\Programs\\Claude\\/i
const MAX_DEPTH = 32

/** Whether a process is one the walk passes over: Explorer, or the Claude desktop app (whose own window is not the terminal). */
function skipped(p: ProcessInfo): boolean {
  if (/^explorer(\.exe)?$/i.test(p.name)) return true
  return /^claude(\.exe)?$/i.test(p.name) && (!p.path || DESKTOP_APP.test(p.path))
}

/** The window handle of the first process at or above `pid` that has one, or undefined. `own` (this server) ends the walk. */
export function findWindowAbove(table: readonly ProcessInfo[], pid: number, own: number = process.pid): number | undefined {
  const byPid = new Map(table.map((p) => [p.pid, p]))
  const seen = new Set<number>()
  for (let at = byPid.get(pid), depth = 0; at && depth < MAX_DEPTH && at.pid !== own && !seen.has(at.pid); at = byPid.get(at.ppid), depth++) {
    seen.add(at.pid)
    if (at.hwnd && !skipped(at)) return at.hwnd
  }
  return undefined
}

const LIST_SCRIPT = `
$w = @{}
Get-Process | ForEach-Object { if ($_.MainWindowHandle -ne 0) { $w[[int]$_.Id] = [int64]$_.MainWindowHandle } }
@(Get-CimInstance Win32_Process | ForEach-Object {
  [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = $_.Name; path = $_.ExecutablePath; hwnd = $w[[int]$_.ProcessId] }
}) | ConvertTo-Json -Compress
`

const focusScript = (hwnd: number) => `
Add-Type -Namespace CC -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'
$h = [IntPtr]${hwnd}
if ([CC.Win]::IsIconic($h)) { [void][CC.Win]::ShowWindow($h, 9) }
[CC.Win]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
[CC.Win]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
if ([CC.Win]::SetForegroundWindow($h)) { 'ok' } else { exit 1 }
`

function runPowerShell(script: string, host: HostEnv): Promise<string | undefined> {
  const exe = path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  return new Promise((resolve) => {
    execFile(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, timeout: FOCUS_TIMEOUT_MS }, (error, stdout) => resolve(error ? undefined : stdout))
  })
}

function parseTable(output: string): ProcessInfo[] {
  const raw: unknown = JSON.parse(output)
  const rows = Array.isArray(raw) ? raw : [raw]
  const table: ProcessInfo[] = []
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue
    const { pid, ppid, name, path: exe, hwnd } = row as Record<string, unknown>
    if (typeof pid !== 'number' || typeof ppid !== 'number' || typeof name !== 'string') continue
    table.push({ pid, ppid, name, path: typeof exe === 'string' ? exe : undefined, hwnd: typeof hwnd === 'number' && hwnd > 0 ? hwnd : undefined })
  }
  return table
}

/** Brings the terminal window above process `pid` to the front. True when it was focused; false for any reason it was not. */
export async function focusSessionWindow(pid: number, options: WindowFocusOptions = {}): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 0) return false
  const host = options.host ?? hostEnv()
  const log = envVar(host, 'CC_OPENER_LOG')
  if (log) {
    try {
      await appendFile(log, JSON.stringify({ target: 'focus', pid, at: new Date().toISOString() }) + '\n')
      return true
    } catch {
      return false
    }
  }
  if (host.platform !== 'win32') return false
  const run = options.run ?? runPowerShell
  try {
    const listed = await run(LIST_SCRIPT, host)
    if (!listed) return false
    const hwnd = findWindowAbove(parseTable(listed), pid)
    if (!hwnd || !Number.isSafeInteger(hwnd)) return false
    return ((await run(focusScript(hwnd), host)) ?? '').trim() === 'ok'
  } catch {
    return false
  }
}
