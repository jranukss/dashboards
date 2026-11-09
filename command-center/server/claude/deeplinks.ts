/**
 * The `claude://` links Command Center opens, and whether this machine can open them (R-OS-24, R-CL-43, ADR-007).
 * The links are undocumented, so a failure is only what can be detected: no handler registered, or the opener erroring.
 */
import { execFile } from 'node:child_process'
import path from 'node:path'
import { PROMPT_LIMIT } from '../../shared/prompt.ts'
import { envVar, hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'

export { PROMPT_LIMIT }

/** The prompt as the link carries it: at most `PROMPT_LIMIT` characters, never half of an emoji. */
export function capPrompt(prompt: string): { prompt: string; cut: boolean } {
  const characters = [...prompt]
  return characters.length > PROMPT_LIMIT ? { prompt: characters.slice(0, PROMPT_LIMIT).join(''), cut: true } : { prompt, cut: false }
}

/**
 * The longest link the opener can be given: Windows allows 32,767 characters on a command line, and the program and its
 * first argument take some. The link is percent-encoded, so 14,000 CJK characters make 126,000.
 */
export const LINK_LIMIT = 30_000

/**
 * `claude://code/new` for a prompt in a folder, every value encoded, with `cut` set when the prompt was shortened: to
 * `PROMPT_LIMIT` characters, and then until the encoded link fits `LINK_LIMIT`. `prompt` is the text the link carries.
 */
export function newSessionUrl(prompt: string, folder: string): { url: string; cut: boolean; prompt: string } {
  const capped = capPrompt(prompt)
  const link = (text: string) => `claude://code/new?q=${encodeURIComponent(text)}&folder=${encodeURIComponent(folder)}`
  const characters = [...capped.prompt]
  let url = link(capped.prompt)
  if (url.length <= LINK_LIMIT) return { url, cut: capped.cut, prompt: capped.prompt }
  // The longest prefix whose link fits; the length of a link only grows with the prefix.
  let fits = 0
  for (let most = characters.length; fits < most; ) {
    const middle = Math.ceil((fits + most) / 2)
    if (link(characters.slice(0, middle).join('')).length <= LINK_LIMIT) fits = middle
    else most = middle - 1
  }
  const text = characters.slice(0, fits).join('')
  url = link(text)
  return { url, cut: true, prompt: text }
}

/** Whether `reg query <key> /ve` finds the key. */
export type RegQuery = (key: string) => Promise<boolean>

const KEYS = ['HKCU\\Software\\Classes\\claude', 'HKLM\\Software\\Classes\\claude']
const CACHE_MS = 60_000

const regQuery =
  (host: HostEnv): RegQuery =>
  (key) =>
    new Promise((resolve) => {
      const reg = path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'reg.exe')
      execFile(reg, ['query', key, '/ve'], { windowsHide: true }, (error) => resolve(!error))
    })

/**
 * A check of whether a `claude:` handler is registered, asked at most once a minute. Only Windows is checked: elsewhere,
 * and while `CC_OPENER_LOG` stands in for the opener (R-Q-3), a handler counts as there. `CC_CLAUDE_HANDLER=absent` makes a test machine
 * without one.
 */
export function createHandlerCheck(query: (host: HostEnv) => RegQuery = regQuery, now: () => number = Date.now): (host?: HostEnv) => Promise<boolean> {
  let cached: { at: number; found: Promise<boolean> } | undefined
  return (host = hostEnv()) => {
    if (envVar(host, 'CC_CLAUDE_HANDLER') === 'absent') return Promise.resolve(false)
    if (host.platform !== 'win32' || envVar(host, 'CC_OPENER_LOG')) return Promise.resolve(true)
    const at = now()
    if (cached && at - cached.at < CACHE_MS) return cached.found
    const ask = query(host)
    const found = (async () => {
      for (const key of KEYS) if (await ask(key)) return true
      return false
    })()
    cached = { at, found }
    return found
  }
}

export const handlerRegistered = createHandlerCheck()
