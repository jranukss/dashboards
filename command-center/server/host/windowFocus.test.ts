import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { hostEnv } from './paths.ts'
import { findWindowAbove, focusSessionWindow } from './windowFocus.ts'
import type { ProcessInfo } from './windowFocus.ts'

const root = tempFolder('cc-window-focus-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
mkdirSync(root, { recursive: true })

const CLI = 'C:\\Users\\j\\.local\\bin\\claude.exe'
const DESKTOP = 'C:\\Users\\j\\AppData\\Local\\AnthropicClaude\\app-1.0\\claude.exe'

describe('T13.03 findWindowAbove', () => {
  it('AC 1: walks up from the session to the first process with a window', () => {
    const table: ProcessInfo[] = [
      { pid: 1, ppid: 0, name: 'WindowsTerminal.exe', hwnd: 300 },
      { pid: 2, ppid: 1, name: 'pwsh.exe' },
      { pid: 3, ppid: 2, name: 'claude.exe', path: CLI },
    ]
    expect(findWindowAbove(table, 3, 99)).toBe(300)
  })

  it('skips Explorer and the Claude desktop app even when they have windows', () => {
    const table: ProcessInfo[] = [
      { pid: 1, ppid: 0, name: 'explorer.exe', hwnd: 100 },
      { pid: 2, ppid: 1, name: 'Claude.exe', path: DESKTOP, hwnd: 200 },
      { pid: 3, ppid: 2, name: 'cmd.exe', hwnd: 300 },
      { pid: 4, ppid: 3, name: 'claude.exe', path: CLI },
    ]
    expect(findWindowAbove(table, 4, 99)).toBe(300)
    expect(findWindowAbove(table.filter((p) => p.pid !== 3), 4, 99)).toBeUndefined()
    expect(findWindowAbove([{ pid: 2, ppid: 1, name: 'claude.exe', hwnd: 5 }], 2, 99)).toBeUndefined()
  })

  it('AC 2: finds nothing for an unknown pid, a broken chain, a loop, or when it reaches this server', () => {
    const table: ProcessInfo[] = [
      { pid: 1, ppid: 2, name: 'a.exe' },
      { pid: 2, ppid: 1, name: 'b.exe' },
      { pid: 5, ppid: 9, name: 'claude.exe', path: CLI },
      { pid: 7, ppid: 8, name: 'claude.exe', path: CLI },
      { pid: 8, ppid: 0, name: 'node.exe', hwnd: 400 },
    ]
    expect(findWindowAbove(table, 42, 99)).toBeUndefined()
    expect(findWindowAbove(table, 1, 99)).toBeUndefined()
    expect(findWindowAbove(table, 5, 99)).toBeUndefined()
    expect(findWindowAbove(table, 7, 8)).toBeUndefined()
  })
})

describe('T13.03 focusSessionWindow', () => {
  const rows = JSON.stringify([
    { pid: 1, ppid: 0, name: 'WindowsTerminal.exe', path: 'C:\\wt.exe', hwnd: 777 },
    { pid: 3, ppid: 1, name: 'claude.exe', path: CLI, hwnd: null },
  ])

  it('AC 1 and 3: lists processes, then restores a minimized window and focuses it with the Alt press, by encoded command', async () => {
    const scripts: string[] = []
    const run = async (script: string) => (scripts.push(script), scripts.length === 1 ? rows : 'ok\r\n')
    expect(await focusSessionWindow(3, { host: hostEnv({}, 'win32'), run })).toBe(true)
    expect(scripts[0]).toContain('Win32_Process')
    expect(scripts[1]).toContain('[IntPtr]777')
    expect(scripts[1]).toContain('IsIconic')
    expect(scripts[1]).toContain('keybd_event(0x12')
    expect(scripts[1]).toContain('SetForegroundWindow')
  })

  it('AC 2: any failure answers false (no window, listing fails, focus refused, bad output, a throw, other platforms)', async () => {
    const host = hostEnv({}, 'win32')
    expect(await focusSessionWindow(404, { host, run: async () => rows })).toBe(false)
    expect(await focusSessionWindow(3, { host, run: async () => undefined })).toBe(false)
    let calls = 0
    expect(await focusSessionWindow(3, { host, run: async () => (++calls === 1 ? rows : undefined) })).toBe(false)
    expect(await focusSessionWindow(3, { host, run: async () => 'not json' })).toBe(false)
    expect(await focusSessionWindow(3, { host, run: async () => Promise.reject(new Error('boom')) })).toBe(false)
    expect(await focusSessionWindow(0, { host, run: async () => rows })).toBe(false)
    expect(await focusSessionWindow(3, { host: hostEnv({}, 'linux'), run: async () => rows })).toBe(false)
  })

  it('with CC_OPENER_LOG it only logs the pid and starts nothing', async () => {
    const log = path.join(root, 'opener.log')
    writeFileSync(log, '')
    const run = async () => {
      throw new Error('must not run')
    }
    expect(await focusSessionWindow(3, { host: hostEnv({ CC_OPENER_LOG: log }, 'win32'), run })).toBe(true)
    expect(readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l))).toEqual([{ target: 'focus', pid: 3, at: expect.any(String) }])
  })
})
