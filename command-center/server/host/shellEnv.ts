/**
 * The login shell's `PATH` on macOS (R-OS-3, ADR-020). An app opened from Finder gets launchd's bare
 * `PATH`, so `claude` in /opt/homebrew/bin or a version manager's folder is invisible. Main reads
 * the shell's `PATH` once at start and passes it to the helper in the environment it spawns; the
 * helper never runs a shell itself. Only `PATH` is taken, nothing else the shell exports.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'

/** How long the shell gets before it is killed and the current `PATH` is kept. */
export const SHELL_TIMEOUT_MS = 3_000
/** Set in the helper's environment when the shell's `PATH` could not be read; Machine shows it. */
export const SHELL_PATH_ERROR = 'CC_SHELL_PATH_ERROR'

const MAX_OUTPUT = 1_000_000

export type ShellPath = { path: string } | { error: string }

/** The shell's own `PATH` from `env -0` output. A login banner can run into the first entry, so a match may follow a newline. */
export function parseShellPath(output: string): string | undefined {
  let found: string | undefined
  for (const entry of output.split('\0')) {
    const match = /(?:^|\n)PATH=([^\n]*)$/.exec(entry)
    if (match) found = match[1]
  }
  return found?.trim() || undefined
}

/** `shellPath`'s folders first, then the current ones it does not already list. */
export function mergePath(shellPath: string, current: string | undefined, delimiter = ':'): string {
  const seen = new Set<string>()
  return [...shellPath.split(delimiter), ...(current ?? '').split(delimiter)].filter((dir) => dir && !seen.has(dir) && seen.add(dir)).join(delimiter)
}

export interface ReadOptions {
  /** The user's shell, from `SHELL`. */
  shell: string
  timeoutMs?: number
  start?: typeof spawn
}

/** Runs `$SHELL -ilc 'env -0'` (an argument array, no shell string) and returns its `PATH`, or why it could not. Never waits past the timeout. */
export function readShellPath({ shell, timeoutMs = SHELL_TIMEOUT_MS, start = spawn }: ReadOptions): Promise<ShellPath> {
  return new Promise((resolve) => {
    // Its own process group, so a hung init script's children go with the shell.
    const child = start(shell, ['-ilc', 'env -0'], { stdio: ['ignore', 'pipe', 'ignore'], detached: true })
    let out = ''
    let done = false
    const finish = (result: ShellPath) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      killGroup(child)
      finish({ error: `${path.posix.basename(shell)} did not answer within ${timeoutMs / 1000} seconds` })
    }, timeoutMs)
    child.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString()
      if (out.length > MAX_OUTPUT) {
        killGroup(child)
        finish({ error: `${path.posix.basename(shell)} printed too much` })
      }
    })
    child.once('error', (e) => finish({ error: (e as NodeJS.ErrnoException).code === 'ENOENT' ? `no shell at ${shell}` : e.message }))
    child.once('close', (code) => {
      const value = parseShellPath(out)
      if (value) finish({ path: value })
      else finish({ error: code === 0 ? `${path.posix.basename(shell)} printed no PATH` : `${path.posix.basename(shell)} exited with code ${code}` })
    })
  })
}

function killGroup(child: ReturnType<typeof spawn>) {
  try {
    if (!child.pid) throw new Error('no pid')
    process.kill(-child.pid, 'SIGKILL')
  } catch {
    child.kill('SIGKILL')
  }
}

export interface HelperEnvOptions {
  platform?: NodeJS.Platform
  /** Only the packaged app is launched from Finder; in development the terminal's `PATH` is already right. */
  packaged: boolean
  read?: (shell: string) => Promise<ShellPath>
}

/**
 * The environment main passes to the helper: `env` with the login shell's `PATH` merged in on macOS in
 * the packaged app, or with `CC_SHELL_PATH_ERROR` when it could not be read. Anywhere else, `env` unchanged.
 */
export async function helperEnv(env: NodeJS.ProcessEnv, { platform = process.platform, packaged, read = (shell) => readShellPath({ shell }) }: HelperEnvOptions): Promise<NodeJS.ProcessEnv> {
  if (platform !== 'darwin' || !packaged) return env
  const shell = env.SHELL && path.posix.isAbsolute(env.SHELL) ? env.SHELL : '/bin/zsh'
  const result = await read(shell)
  if ('error' in result) return { ...env, [SHELL_PATH_ERROR]: result.error }
  return { ...env, PATH: mergePath(result.path, env.PATH) }
}
