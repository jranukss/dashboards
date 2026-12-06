import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { claudeHome, hostEnv } from './paths.ts'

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
