/**
 * Opening a terminal that runs a command in a folder (R-OS-30 to R-OS-33): Windows Terminal first,
 * then Command Prompt. A launch counts only if the process is still alive about 120 ms later, or has
 * already exited with code 0: `wt.exe` and `cmd /c start` hand the window to another process and
 * leave. One that fails at once moves on to the next, and the last error names everything tried.
 * `CC_TERMINAL` (`wt` or `cmd`, as the machine report reads it) allows that one terminal only.
 * With `CC_OPENER_LOG` set, `{target: 'terminal', folder, argv}` is appended to that file instead and no
 * window opens (R-Q-3), as the opener does for links.
 */
import { spawn } from 'node:child_process'
import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { resolveFolder } from './folders.ts'
import { findExecutable, isExecutableFile } from './locate.ts'
import { envVar, hostEnv } from './paths.ts'
import { childEnv, hasControlChars } from './processes.ts'
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import type { HostEnv } from './paths.ts'

export type TerminalKind = 'wt' | 'cmd'
export type TerminalResult = { ok: true; terminal: TerminalKind; name: string } | { ok: false; reason: string }

/** How long a launched terminal must stay alive to count as started (R-OS-32). */
export const LIVENESS_MS = 120

const NAMES: Record<TerminalKind, string> = { wt: 'Windows Terminal', cmd: 'Command Prompt' }
const CMD_UNSAFE = /["%&|<>^()]/
const NOT_FOUND = 'No terminal found: install Windows Terminal, or check cmd.exe is on PATH'

export interface TerminalOptions {
  host?: HostEnv
  /** Starts a program; tests replace it to avoid opening a window. */
  spawn?: (exe: string, args: string[], options: SpawnOptions) => ChildProcess
}

interface Candidate {
  kind: TerminalKind
  exe: string
  args: string[]
  verbatim: boolean
}

/**
 * Opens `argv` in a terminal whose folder is `folder`. `argv[0]` must be an absolute path, so the
 * terminal never searches the folder or PATH for it. `preference` is tried first.
 */
export async function openTerminal(folder: string, argv: string[], preference?: TerminalKind, options: TerminalOptions = {}): Promise<TerminalResult> {
  const host = options.host ?? hostEnv()
  const invalid = validate(argv, host)
  if (invalid) return { ok: false, reason: invalid }
  const resolved = await resolveFolder(folder)
  if (!resolved.ok) return { ok: false, reason: `Can't open a terminal: the folder is ${FOLDER_REASONS[resolved.reason]}` }
  const log = envVar(host, 'CC_OPENER_LOG')
  if (log) {
    try {
      await appendFile(log, JSON.stringify({ target: 'terminal', folder: resolved.path, argv, at: new Date().toISOString() }) + '\n')
      return { ok: true, terminal: 'cmd', name: NAMES.cmd }
    } catch (error) {
      return { ok: false, reason: `Couldn't write the opener log: ${(error as Error).message}` }
    }
  }
  if (host.platform !== 'win32') return { ok: false, reason: 'Terminals are only set up for Windows in v1' }

  const forced = envVar(host, 'CC_TERMINAL')
  const order: TerminalKind[] = forced === 'wt' || forced === 'cmd' ? [forced] : preference === 'cmd' ? ['cmd', 'wt'] : ['wt', 'cmd']
  const run = options.spawn ?? spawn
  const tried: string[] = []
  for (const kind of order) {
    const candidate = build(kind, resolved.path, argv, host)
    if ('skip' in candidate) {
      tried.push(`${NAMES[kind]}: ${candidate.skip}`)
      continue
    }
    const failure = await launch(candidate, resolved.path, host, run)
    if (!failure) return { ok: true, terminal: kind, name: NAMES[kind] }
    tried.push(`${NAMES[kind]}: ${failure}`)
  }
  return { ok: false, reason: `${NOT_FOUND} (tried ${tried.join('; ')})` }
}

const FOLDER_REASONS = { missing: 'missing', 'not-folder': 'not a folder', 'cant-enter': 'not readable', 'not-absolute': 'not a full path' } as const

function validate(argv: unknown, host: HostEnv): string | undefined {
  if (!Array.isArray(argv) || argv.length === 0 || argv.some((a) => typeof a !== 'string')) return "Can't open a terminal: there is no command to run"
  const p = host.platform === 'win32' ? path.win32 : path.posix
  if (!argv[0] || !p.isAbsolute(argv[0])) return "Can't open a terminal: the program must be given as a full path"
  if (argv.some((a) => hasControlChars(a))) return "Can't open a terminal: the command has characters that cannot be passed on"
}

function build(kind: TerminalKind, folder: string, argv: string[], host: HostEnv): Candidate | { skip: string } {
  if (kind === 'wt') {
    const exe = findExecutable('wt.exe', host)
    return exe ? { kind, exe, args: ['-d', folder, ...argv], verbatim: false } : { skip: 'not found' }
  }
  const exe = envVar(host, 'ComSpec') ?? path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'cmd.exe')
  if (!isExecutableFile(exe, host)) return { skip: 'not found' }
  // cmd expands %VAR%, ends a quoted string at a quote and reads & | < > ^ ( ) as its own syntax even
  // next to quotes (the doubled outer quotes below leave the arguments outside cmd's quote pairs), so
  // an argument with any of them can't be passed safely.
  if ([exe, ...argv].some((a) => CMD_UNSAFE.test(a))) return { skip: 'the command has a character that cmd.exe cannot pass on safely (one of " % & | < > ^ ( ))' }
  // The doubled outer quotes keep cmd /k from stripping the first and last quote of the command.
  // Backslashes at the end of an argument are doubled so the program's own parser doesn't read them as escaping the closing quote.
  const command = argv.map((a) => `"${a.replace(/\\+$/, (run) => run + run)}"`).join(' ')
  return { kind, exe, args: ['/d', '/c', `start "" "${exe}" /k "${command}"`], verbatim: true }
}

/** Starts one candidate; resolves to why it failed, or undefined when it is running. */
function launch(candidate: Candidate, folder: string, host: HostEnv, run: NonNullable<TerminalOptions['spawn']>): Promise<string | undefined> {
  return new Promise((resolve) => {
    let child: ChildProcess
    try {
      child = run(candidate.exe, candidate.args, {
        cwd: folder,
        detached: true,
        stdio: 'ignore',
        env: childEnv(host.env),
        windowsVerbatimArguments: candidate.verbatim,
      })
    } catch (error) {
      resolve((error as Error).message)
      return
    }
    const timer = setTimeout(() => {
      child.unref()
      resolve(undefined)
    }, LIVENESS_MS)
    child.once('error', (error) => {
      clearTimeout(timer)
      resolve((error as NodeJS.ErrnoException).code === 'ENOENT' ? 'not found' : error.message)
    })
    child.once('exit', (code) => {
      if (code === 0) return
      clearTimeout(timer)
      resolve(`it exited at once${code === null ? '' : ` with code ${code}`}`)
    })
  })
}
