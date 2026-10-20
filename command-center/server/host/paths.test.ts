import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { claudeHome, desktopCandidates, desktopData, hostEnv } from './paths.ts'

let root = ''
let home = ''
let appData = ''
let localAppData = ''
beforeEach(() => {
  // A space in the path, as in C:\Users\Juan Ramirez.
  root = mkdtempSync(path.join(os.tmpdir(), 'cc paths '))
  home = path.join(root, 'home')
  appData = path.join(root, 'AppData', 'Roaming')
  localAppData = path.join(root, 'AppData', 'Local')
  for (const dir of [home, appData, localAppData]) mkdirSync(dir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const windows = (extra: NodeJS.ProcessEnv = {}) => hostEnv({ USERPROFILE: home, APPDATA: appData, LOCALAPPDATA: localAppData, ...extra }, 'win32')
const sessionsIn = (dir: string) => {
  mkdirSync(path.join(dir, 'claude-code-sessions'), { recursive: true })
  return dir
}

describe('claudeHome', () => {
  it('CC_CLAUDE_HOME wins over CLAUDE_CONFIG_DIR, which wins over ~/.claude', () => {
    const fixture = path.join(root, 'fixture home')
    expect(claudeHome(windows({ CC_CLAUDE_HOME: fixture, CLAUDE_CONFIG_DIR: path.join(root, 'cfg') }))).toEqual({ path: fixture, setBy: 'CC_CLAUDE_HOME' })
    expect(claudeHome(windows({ CLAUDE_CONFIG_DIR: path.join(root, 'cfg') }))).toEqual({ path: path.join(root, 'cfg'), setBy: 'CLAUDE_CONFIG_DIR' })
    expect(claudeHome(windows())).toEqual({ path: path.join(home, '.claude') })
  })

  it('ignores an empty override', () => {
    expect(claudeHome(windows({ CC_CLAUDE_HOME: '', CLAUDE_CONFIG_DIR: '' }))).toEqual({ path: path.join(home, '.claude') })
  })
})

describe('desktopData', () => {
  it('CC_CLAUDE_DESKTOP points at a fixture folder (AC 1)', () => {
    const fixture = sessionsIn(path.join(root, 'desktop fixture'))
    expect(desktopData(windows({ CC_CLAUDE_DESKTOP: fixture }))).toMatchObject({ path: fixture, setBy: 'CC_CLAUDE_DESKTOP', state: 'found' })
  })

  it('finds the classic install in %APPDATA%\\Claude', () => {
    const classic = sessionsIn(path.join(appData, 'Claude'))
    expect(desktopData(windows())).toMatchObject({ path: classic, state: 'found' })
    expect(desktopData(windows()).setBy).toBeUndefined()
  })

  it('globs the MSIX package suffix (AC 2)', () => {
    const msix = sessionsIn(path.join(localAppData, 'Packages', 'Claude_abc123', 'LocalCache', 'Roaming', 'Claude'))
    // A classic folder without session records does not win.
    mkdirSync(path.join(appData, 'Claude'))
    mkdirSync(path.join(localAppData, 'Packages', 'Other_xyz'))
    expect(desktopData(windows())).toMatchObject({ path: msix, state: 'found' })
  })

  it('is not installed, not an error, when no folder has claude-code-sessions (AC 3)', () => {
    mkdirSync(path.join(appData, 'Claude'))
    const report = desktopData(windows())
    expect(report.state).toBe('not-installed')
    expect(report.state).not.toBe('cant-read')
    expect(report.reason).toContain('claude-code-sessions')
    expect(desktopData(windows({ CC_CLAUDE_DESKTOP: path.join(root, 'empty') }))).toMatchObject({ state: 'not-installed', setBy: 'CC_CLAUDE_DESKTOP' })
  })

  it('reports a folder that exists but cannot be read (AC 4)', () => {
    const classic = sessionsIn(path.join(appData, 'Claude'))
    const sessions = path.join(classic, 'claude-code-sessions')
    const lock = () => (process.platform === 'win32' ? execFileSync('icacls', [sessions, '/deny', '*S-1-1-0:(RD)'], { stdio: 'ignore' }) : chmodSync(sessions, 0))
    const unlock = () => (process.platform === 'win32' ? execFileSync('icacls', [sessions, '/remove:d', '*S-1-1-0'], { stdio: 'ignore' }) : chmodSync(sessions, 0o755))
    lock()
    try {
      const report = desktopData(windows())
      expect(report).toMatchObject({ path: classic, state: 'cant-read' })
      expect(report.reason).toBe("Found the desktop app, but can't read its sessions: permission denied")
    } finally {
      unlock()
    }
  })
})

describe('desktopCandidates', () => {
  it('macOS and Linux candidates (LATER to verify)', () => {
    expect(desktopCandidates(hostEnv({ HOME: '/Users/juan' }, 'darwin'))).toEqual(['/Users/juan/Library/Application Support/Claude-3p', '/Users/juan/Library/Application Support/Claude'])
    expect(desktopCandidates(hostEnv({ HOME: '/home/juan' }, 'linux'))).toEqual(['/home/juan/.config/Claude'])
    expect(desktopCandidates(hostEnv({ HOME: '/home/juan', XDG_CONFIG_HOME: '/xdg' }, 'linux'))).toEqual(['/xdg/Claude'])
  })
})
