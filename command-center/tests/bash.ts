import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

/** The bash that parses Claude's hook command: Git Bash on Windows (not WSL's bash.exe in System32, which cannot run a Windows path), `/bin/bash` elsewhere. Undefined when there is none. */
export function findBash(): string | undefined {
  if (process.platform !== 'win32') return existsSync('/bin/bash') ? '/bin/bash' : undefined
  const git = 'C:\\Program Files\\Git\\bin\\bash.exe'
  if (existsSync(git)) return git
  try {
    const found = execFileSync('where', ['bash'], { encoding: 'utf8' }).split(/\r?\n/)
    return found.find((f) => f && !/[\\/]system32[\\/]/i.test(f) && existsSync(f))
  } catch {
    return undefined
  }
}
