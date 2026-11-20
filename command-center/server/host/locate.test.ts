import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { claudeBin, executableSearchDirs, findExecutable, isExecutableFile } from './locate.ts'
import { hostEnv } from './paths.ts'
import { mergePath } from './shellEnv.ts'

let root = ''
let home = ''
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'cc locate '))
  home = path.join(root, 'Juan Ramirez')
  mkdirSync(home)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** An empty file named `name` in `dir` under the temp root. */
function file(dir: string, name: string): string {
  mkdirSync(dir, { recursive: true })
  const p = path.join(dir, name)
  writeFileSync(p, '')
  return p
}

const windows = (env: NodeJS.ProcessEnv) => hostEnv({ USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), ...env }, 'win32')

describe('findExecutable on macOS', () => {
  const mac = (env: NodeJS.ProcessEnv) => hostEnv({ HOME: home, ...env }, 'darwin')
  /** A folder under the temp root, written the POSIX way: a PATH cannot carry `C:` (its delimiter is `:`), and Node reads `/Users/...` as the current drive's. */
  const posix = (...parts: string[]) => path.join(root, ...parts).replace(/^[A-Za-z]:/, '').split(path.sep).join('/')
  const claude = (...dir: string[]) => {
    file(path.join(root, ...dir), 'claude')
    return `${posix(...dir)}/claude`
  }

  it('T14.08 darwin finds claude in /opt/homebrew/bin from the merged PATH', () => {
    // The folder is on the PATH main merged in from the login shell, not on launchd's bare one.
    const brew = claude('opt', 'homebrew', 'bin')
    const merged = mergePath(`${posix('opt', 'homebrew', 'bin')}:/usr/bin`, '/usr/bin:/bin')
    expect(findExecutable('claude', mac({ PATH: merged }))).toBe(brew)
    expect(claudeBin(mac({ PATH: merged }))).toEqual({ path: brew, found: true })
  })

  it('a PATH folder with spaces works, and a PATH without the folder does not find it (negative)', () => {
    const spaced = claude('My Tools', 'bin')
    expect(findExecutable('claude', mac({ PATH: `/usr/bin:${posix('My Tools', 'bin')}` }))).toBe(spaced)
    expect(findExecutable('claude', mac({ PATH: '/usr/bin:/bin' }))).toBeUndefined()
  })
})

describe('findExecutable', () => {
  it('looks on PATH first', () => {
    const onPath = file(path.join(root, 'bin one'), 'claude.exe')
    file(path.join(home, '.local', 'bin'), 'claude.exe')
    expect(findExecutable('claude', windows({ PATH: `${path.join(root, 'empty')};"${path.dirname(onPath)}";` }))).toBe(onPath)
  })

  it('finds claude.exe only in ~/.local/bin (AC 5)', () => {
    const installed = file(path.join(home, '.local', 'bin'), 'claude.exe')
    expect(findExecutable('claude', windows({ PATH: path.join(root, 'empty') }))).toBe(installed)
  })

  it('then ~/.claude/local', () => {
    const local = file(path.join(home, '.claude', 'local'), 'claude.exe')
    expect(findExecutable('claude', windows({ PATH: '' }))).toBe(local)
  })

  it('skips a directory named claude.exe on PATH (AC 5, negative)', () => {
    const fake = path.join(root, 'bin')
    mkdirSync(path.join(fake, 'claude.exe'), { recursive: true })
    expect(findExecutable('claude', windows({ PATH: fake }))).toBeUndefined()
    const installed = file(path.join(home, '.local', 'bin'), 'claude.exe')
    expect(findExecutable('claude', windows({ PATH: fake }))).toBe(installed)
  })

  it('reads Path in any case on Windows', () => {
    const exe = file(path.join(root, 'bin'), 'claude.exe')
    expect(findExecutable('claude', windows({ Path: path.dirname(exe) }))).toBe(exe)
  })

  it('finds wt.exe in WindowsApps when it is not on PATH', () => {
    const wt = file(path.join(home, 'AppData', 'Local', 'Microsoft', 'WindowsApps'), 'wt.exe')
    expect(findExecutable('wt.exe', windows({ PATH: '' }))).toBe(wt)
  })

  it('searches PATH, then the installer folders, without repeats', () => {
    const local = path.join(home, '.local', 'bin')
    expect(executableSearchDirs('claude', windows({ PATH: `${local};${path.join(root, 'x')}` }))).toEqual([local, path.join(root, 'x'), path.join(home, '.claude', 'local')])
    expect(executableSearchDirs('claude', hostEnv({ HOME: '/home/juan', PATH: '/usr/bin' }, 'linux'))).toEqual([
      '/usr/bin',
      '/home/juan/.local/bin',
      '/home/juan/.claude/local',
      '/opt/homebrew/bin',
      '/usr/local/bin',
    ])
  })
})

describe('isExecutableFile', () => {
  const denied = () => {
    throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
  }

  it('counts a Windows App Execution Alias, which stat refuses but lstat sees as a link', () => {
    const alias = { statSync: denied, lstatSync: () => ({ isSymbolicLink: () => true }) }
    expect(isExecutableFile('C:\\WindowsApps\\wt.exe', windows({}), alias)).toBe(true)
  })

  it('does not count an unreadable entry that is not a link, or a refused stat elsewhere', () => {
    expect(isExecutableFile('C:\\Tools\\wt.exe', windows({}), { statSync: denied, lstatSync: () => ({ isSymbolicLink: () => false }) })).toBe(false)
    expect(isExecutableFile('/usr/bin/wt', hostEnv({ HOME: '/home/juan' }, 'linux'), { statSync: denied, lstatSync: () => ({ isSymbolicLink: () => true }) })).toBe(false)
  })

  it('skips binaries inside a macOS app bundle', () => {
    const stats = { statSync: () => ({ isFile: () => true }), lstatSync: () => ({ isSymbolicLink: () => false }) }
    expect(isExecutableFile('/Applications/Claude.app/Contents/MacOS/claude', hostEnv({ HOME: '/Users/juan' }, 'darwin'), stats)).toBe(false)
  })
})

describe('claudeBin', () => {
  it('CC_CLAUDE_BIN replaces the lookup', () => {
    const stub = file(path.join(root, 'stub'), 'stub-claude.mjs')
    expect(claudeBin(windows({ PATH: '', CC_CLAUDE_BIN: stub }))).toEqual({ path: stub, found: true, setBy: 'CC_CLAUDE_BIN' })
  })

  it('a missing CC_CLAUDE_BIN is not found, with no fallback to PATH', () => {
    const onPath = file(path.join(root, 'bin'), 'claude.exe')
    const missing = path.join(root, 'missing.mjs')
    expect(claudeBin(windows({ PATH: path.dirname(onPath), CC_CLAUDE_BIN: missing }))).toEqual({ path: missing, found: false, setBy: 'CC_CLAUDE_BIN' })
  })

  it('not found anywhere', () => {
    expect(claudeBin(windows({ PATH: '' }))).toEqual({ path: '', found: false })
  })
})
