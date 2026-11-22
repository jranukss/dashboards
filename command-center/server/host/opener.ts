/**
 * Opening a URL or a folder with the OS opener (R-OS-20, R-OS-21). The target is one argument: on
 * Windows `rundll32 url.dll,FileProtocolHandler` passes a query string through, where `explorer.exe`
 * drops it and `cmd /c start` expands `%` escapes. With `CC_OPENER_LOG` set, the target is appended
 * to that file instead and nothing is launched (R-Q-3).
 */
import { spawn } from 'node:child_process'
import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { childEnv, hasControlChars } from './processes.ts'
import { envVar, hostEnv } from './paths.ts'
import type { HostEnv } from './paths.ts'

export type OpenResult = { ok: true } | { ok: false; reason: string }

export interface OpenOptions {
  host?: HostEnv
  /** The program to run instead of the platform's opener; tests use it to stand in for a missing one. */
  opener?: string
}

/** Opens `target` (a URL or a folder). Never throws and never leaves the server with an unhandled `error`. */
export async function open(target: string, options: OpenOptions = {}): Promise<OpenResult> {
  const host = options.host ?? hostEnv()
  if (typeof target !== 'string' || target === '' || target.includes('"') || hasControlChars(target)) {
    return { ok: false, reason: 'Nothing to open: the link or folder is empty or has characters that cannot be passed on' }
  }
  const log = envVar(host, 'CC_OPENER_LOG')
  if (log) {
    try {
      await appendFile(log, JSON.stringify({ target, at: new Date().toISOString() }) + '\n')
      return { ok: true }
    } catch (error) {
      return { ok: false, reason: `Couldn't write the opener log: ${(error as Error).message}` }
    }
  }
  const [exe, args] = openCommand(target, host, options.opener)
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, env: childEnv(host.env) })
    } catch (error) {
      // Some failures throw instead of raising `error`: a link past the command-line limit is ENAMETOOLONG.
      const code = (error as NodeJS.ErrnoException).code
      resolve({ ok: false, reason: `Couldn't open it: ${code === 'ENAMETOOLONG' ? 'the task is too long for Claude desktop to open. Shorten its details' : (error as Error).message}` })
      return
    }
    child.once('error', (error) => resolve({ ok: false, reason: `Couldn't open it: ${(error as NodeJS.ErrnoException).code === 'ENOENT' ? `${path.basename(exe)} was not found` : error.message}` }))
    child.once('spawn', () => {
      child.unref()
      resolve({ ok: true })
    })
  })
}

/** The program and arguments that open `target`: `rundll32` on Windows, `open` on macOS, `xdg-open` elsewhere. */
export function openCommand(target: string, host: HostEnv, opener?: string): [string, string[]] {
  if (host.platform === 'win32') {
    const root = envVar(host, 'SystemRoot') ?? 'C:\\Windows'
    return [opener ?? path.win32.join(root, 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', target]]
  }
  return [opener ?? (host.platform === 'darwin' ? 'open' : 'xdg-open'), [target]]
}
