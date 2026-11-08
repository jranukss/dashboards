/**
 * Browse: the native Windows folder dialog, opened through PowerShell (ADR-008, R-PROJ-4). A page can't
 * learn an absolute folder path, so the server asks the OS. The dialog is owned by a TopMost form, so it
 * opens in front of the browser. Only one is open at a time, and it is closed after five minutes.
 */
import path from 'node:path'
import { envVar, hostEnv } from './paths.ts'
import type { HostEnv } from './paths.ts'
import { killTree, spawnChild } from './processes.ts'

export type PickResult =
  | { path: string }
  | { cancelled: true }
  /** Another dialog is already open. */
  | { busy: true }
  | { error: string }

export interface PickOptions {
  host?: HostEnv
  /** The program to run instead of Windows PowerShell; tests use it to stand in for the dialog. */
  program?: string
  timeoutMs?: number
}

export const PICK_TIMEOUT_MS = 5 * 60 * 1000

/** Prints `{"path":...}` or `{"cancelled":true}`; UTF-8 without a BOM so non-ASCII folder names survive. */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(0, 0)
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'Choose a folder'
$dialog.ShowNewFolderButton = $true
try {
  $owner.Show()
  $owner.Activate()
  if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    ConvertTo-Json -Compress @{ path = $dialog.SelectedPath }
  } else {
    ConvertTo-Json -Compress @{ cancelled = $true }
  }
} finally {
  $dialog.Dispose()
  $owner.Dispose()
}
`

let open = false

/** Opens the dialog and waits for the folder. Never throws; a second call while one is open gets `busy`. */
export async function pickFolder(options: PickOptions = {}): Promise<PickResult> {
  const host = options.host ?? hostEnv()
  const program = options.program ?? powershell(host)
  if (!program) return { error: 'The folder picker only works on Windows.' }
  if (open) return { busy: true }
  open = true
  try {
    return await run(program, host, options.timeoutMs ?? PICK_TIMEOUT_MS)
  } finally {
    open = false
  }
}

/**
 * The environment PowerShell runs with. It exits before the dialog shows when USERPROFILE is a fake folder, as the
 * dev fixtures make it (R-Q-3), so `CC_REAL_USERPROFILE`, when set, gives it back the real one.
 */
export function pickerEnv(host: HostEnv): NodeJS.ProcessEnv {
  const real = envVar(host, 'CC_REAL_USERPROFILE')
  return real ? { ...host.env, USERPROFILE: real } : host.env
}

function powershell(host: HostEnv): string | undefined {
  if (host.platform !== 'win32') return undefined
  return path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

function run(program: string, host: HostEnv, timeoutMs: number): Promise<PickResult> {
  const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64')
  const child = spawnChild(program, ['-NoProfile', '-STA', '-EncodedCommand', encoded], { env: pickerEnv(host) })
  return new Promise((resolve) => {
    let out = ''
    let done = false
    const finish = (result: PickResult) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      if (child.pid) void killTree(child.pid, host)
      finish({ error: 'The folder picker timed out.' })
    }, timeoutMs)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      out += chunk
    })
    child.once('error', (error) => finish({ error: `Couldn't start the folder picker: ${(error as NodeJS.ErrnoException).code ?? 'error'}` }))
    child.once('close', (code) => finish(code === 0 ? parse(out) : { error: `The folder picker exited with code ${code}.` }))
  })
}

function parse(out: string): PickResult {
  const line = out.replace(/^\uFEFF/, '').trim().split(/\r?\n/).pop() ?? ''
  try {
    const value = JSON.parse(line) as { path?: unknown; cancelled?: unknown }
    if (value.cancelled === true) return { cancelled: true }
    if (typeof value.path === 'string' && value.path !== '') return { path: value.path }
  } catch {
    // Falls through to the error below.
  }
  return { error: "The folder picker's answer was not understood." }
}
