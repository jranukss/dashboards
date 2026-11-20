import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MachineReport, MachineRow, MachineRowId } from '../../shared/machine.ts'
import type { HooksRecord } from '../../shared/model.ts'
import { removeSandbox } from '../../tests/fixtures/sandbox.ts'
import { rawRequest } from '../../tests/request.ts'
import { createApp } from '../app.ts'
import type { CliVersion } from '../claude/version.ts'
import { createMachine, importNote } from './machine.ts'
import { hostEnv } from './paths.ts'

// These tests start child processes, which a busy Windows machine can take longer than 5 s to start (T01.13).
vi.setConfig({ testTimeout: 20_000 })

let root = ''
let env: NodeJS.ProcessEnv = {}
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'cc machine '))
  const home = path.join(root, 'Juan Ramirez')
  mkdirSync(home)
  env = {
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    PATH: path.join(root, 'bin'),
    ComSpec: path.join(root, 'missing-cmd.exe'),
  }
})
afterEach(() => removeSandbox(root))

function file(dir: string, name: string): string {
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, name), '')
  return path.join(dir, name)
}

function folder(...parts: string[]): string {
  const dir = path.join(root, ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}

const row = (report: MachineReport, id: MachineRowId) => report.rows.find((r) => r.id === id)!

describe('createMachine', () => {
  it('T12.03 the hooks row follows the installer record, and the install-or-remove words it uses', () => {
    let record: HooksRecord | undefined
    const machine = createMachine(folder('data'), hostEnv(env, 'win32'), () => record)
    expect(row(machine.machineReport(), 'hooks').state).toBe('pending')
    record = { state: 'installed', at: 1, path: '/claude/settings.json' }
    expect(row(machine.machineReport(), 'hooks')).toMatchObject({ state: 'found', reason: 'Installed', path: '/claude/settings.json' })
    record = { state: 'failed', at: 1, reason: "settings file isn't valid JSON" }
    expect(row(machine.recheck(), 'hooks')).toMatchObject({ state: 'cant-read', reason: "Can't install: settings file isn't valid JSON" })
    record = { state: 'failed', at: 1, reason: 'Claude CLI home not found' }
    expect(row(machine.machineReport(), 'hooks')).toMatchObject({ state: 'not-found', reason: 'Not installed: Claude CLI home not found' })
    record = { state: 'removed', at: 1 }
    expect(row(machine.machineReport(), 'hooks').state).toBe('not-installed')
  })

  it('T09.04 the calendar row follows the last refresh once there is one', () => {
    let calendar: MachineRow | undefined
    const machine = createMachine(folder('data'), hostEnv(env, 'win32'), undefined, () => calendar)
    expect(row(machine.machineReport(), 'calendar').state).toBe('pending')
    calendar = { id: 'calendar', label: 'Google Calendar', path: '', state: 'found', reason: 'Connected through your claude.ai account · last updated 09:05' }
    expect(row(machine.machineReport(), 'calendar')).toEqual(calendar)
    expect(row(machine.recheck(), 'calendar')).toEqual(calendar)
    expect(machine.machineReport().rows.map((r) => r.id)).toEqual(['claude-cli', 'claude-home', 'claude-desktop', 'terminal', 'data', 'calendar', 'hooks'])
  })

  it('T14.04 the data row carries the note about the v1 copy once it is known', () => {
    let note: string | undefined
    const machine = createMachine(folder('data'), hostEnv(env, 'win32'), undefined, undefined, undefined, () => note)
    expect(row(machine.machineReport(), 'data').note).toBeUndefined()
    note = 'Copied from C:/v1 on Nov 18, 2026. That folder was not changed.'
    expect(row(machine.machineReport(), 'data')).toMatchObject({ note, path: path.join(root, 'data') })
    expect(row(machine.recheck(), 'data').note).toBe(note)
  })

  it('T14.04 importNote words C-SET-3 and C-SET-4', () => {
    const from = 'C:/v1 data'
    const at = new Date(2026, 10, 18, 9, 30).getTime()
    expect(importNote({ from, at, sha256: 'x' }, undefined)).toBe('Copied from C:/v1 data on Nov 18, 2026. That folder was not changed.')
    expect(importNote(undefined, { from, reason: 'cc-store.json is not valid JSON (line 1 column 5)' })).toBe("Couldn't copy the v1 data from C:/v1 data: cc-store.json is not valid JSON (line 1 column 5). Command Center started empty; the v1 folder was not changed.")
    expect(importNote(undefined, { from, reason: 'It ended.' })).toContain('It ended. Command')
    expect(importNote(undefined, undefined)).toBeUndefined()
  })

  it('T15.02 the version row follows the CLI check and is absent while the CLI is missing', () => {
    const bin = file(path.join(root, 'bin'), 'claude.exe')
    let version: CliVersion | undefined
    const machine = createMachine(folder('data'), hostEnv(env, 'win32'), undefined, undefined, () => version)
    expect(machine.machineReport().rows.some((r) => r.id === 'claude-version')).toBe(false)
    version = { state: 'old', version: '2.1.1', minimum: '2.1.318' }
    const rows = machine.machineReport().rows
    expect(rows.map((r) => r.id).slice(0, 3)).toEqual(['claude-cli', 'claude-version', 'claude-home'])
    expect(row(machine.machineReport(), 'claude-version')).toMatchObject({ state: 'cant-read', reason: 'Claude Code 2.1.1 is older than this app needs (2.1.318). Update Claude Code.' })
    version = { state: 'ok', version: '2.1.328', minimum: '2.1.318' }
    expect(row(machine.recheck(), 'claude-version')).toMatchObject({ state: 'found', reason: 'Claude Code 2.1.328' })
    version = { state: 'unreadable', minimum: '2.1.318' }
    expect(row(machine.machineReport(), 'claude-version').state).toBe('cant-read')
    rmSync(bin)
    expect(machine.recheck().rows.some((r) => r.id === 'claude-version')).toBe(false)
  })

  it('lists the rows in Settings order, calendar and hooks pending', () => {
    const report = createMachine(folder('data'), hostEnv(env, 'win32')).machineReport()
    expect(report.rows.map((r) => [r.id, r.label])).toEqual([
      ['claude-cli', 'Claude CLI'],
      ['claude-home', 'Claude CLI home'],
      ['claude-desktop', 'Claude desktop app data'],
      ['terminal', 'Terminal'],
      ['data', 'Command Center data'],
      ['calendar', 'Google Calendar'],
      ['hooks', 'Claude Code hooks'],
    ])
    expect(row(report, 'calendar').state).toBe('pending')
    expect(row(report, 'hooks').state).toBe('pending')
    expect(Date.parse(report.checkedAt)).not.toBeNaN()
  })

  it('shows the CC_CLAUDE_HOME and CC_CLAUDE_DESKTOP fixture paths and says so (AC 1)', () => {
    const claudeHome = folder('fixtures', 'claude-home')
    const desktop = folder('fixtures', 'desktop', 'msix')
    folder('fixtures', 'desktop', 'msix', 'claude-code-sessions')
    const report = createMachine(folder('data'), hostEnv({ ...env, CC_CLAUDE_HOME: claudeHome, CC_CLAUDE_DESKTOP: desktop }, 'win32')).machineReport()
    expect(row(report, 'claude-home')).toMatchObject({ path: claudeHome, setBy: 'CC_CLAUDE_HOME', state: 'found' })
    expect(row(report, 'claude-desktop')).toMatchObject({ path: desktop, setBy: 'CC_CLAUDE_DESKTOP', state: 'found' })
  })

  it('a missing desktop app reads not-installed (AC 3)', () => {
    const report = createMachine(folder('data'), hostEnv({ ...env, CC_CLAUDE_DESKTOP: folder('empty') }, 'win32')).machineReport()
    expect(row(report, 'claude-desktop')).toMatchObject({ state: 'not-installed', setBy: 'CC_CLAUDE_DESKTOP' })
  })

  it('recheck turns the CLI row found once claude.exe appears on PATH, without a restart (AC 6)', () => {
    const machine = createMachine(folder('data'), hostEnv(env, 'win32'))
    expect(row(machine.machineReport(), 'claude-cli')).toMatchObject({ state: 'not-found', path: '', reason: 'Not on PATH or in ~/.local/bin or ~/.claude/local' })
    const exe = file(path.join(root, 'bin'), 'claude.exe')
    expect(row(machine.machineReport(), 'claude-cli').state).toBe('not-found')
    const report = machine.recheck()
    expect(row(report, 'claude-cli')).toMatchObject({ state: 'found', path: exe, reason: 'On PATH' })
    expect(machine.machineReport()).toBe(report)
  })

  it('T14.08 adds why the shell PATH could not be read to the CLI row, found or not (AC 2)', () => {
    const reason = 'zsh did not answer within 3 seconds'
    const missing = createMachine(folder('data'), hostEnv({ ...env, CC_SHELL_PATH_ERROR: reason }, 'win32')).machineReport()
    expect(row(missing, 'claude-cli')).toMatchObject({ state: 'not-found', reason: `Not on PATH or in ~/.local/bin or ~/.claude/local. Couldn't read your shell's PATH: ${reason}` })
    const exe = file(path.join(root, 'bin'), 'claude.exe')
    const found = createMachine(folder('data'), hostEnv({ ...env, PATH: path.dirname(exe), CC_SHELL_PATH_ERROR: reason }, 'win32')).machineReport()
    expect(row(found, 'claude-cli')).toMatchObject({ state: 'found', reason: `On PATH. Couldn't read your shell's PATH: ${reason}` })
    expect(row(createMachine(folder('data'), hostEnv(env, 'win32')).machineReport(), 'claude-cli').reason).not.toContain('shell')
  })

  it('reads the environment once: later changes reach neither the report nor recheck', () => {
    const live = { ...env }
    const machine = createMachine(folder('data'), hostEnv(live, 'win32'))
    live.CC_CLAUDE_BIN = file(folder('stub'), 'stub-claude.mjs')
    expect(row(machine.recheck(), 'claude-cli').setBy).toBeUndefined()
  })

  it('names an installer folder the CLI was found in', () => {
    const exe = file(path.join(env.USERPROFILE!, '.local', 'bin'), 'claude.exe')
    expect(row(createMachine(folder('data'), hostEnv(env, 'win32')).machineReport(), 'claude-cli')).toMatchObject({
      state: 'found',
      path: exe,
      reason: `In ${path.dirname(exe)}`,
    })
  })

  it('a missing CC_CLAUDE_BIN is not found and says which variable set it', () => {
    const missing = path.join(root, 'missing.mjs')
    file(path.join(root, 'bin'), 'claude.exe')
    expect(row(createMachine(folder('data'), hostEnv({ ...env, CC_CLAUDE_BIN: missing }, 'win32')).machineReport(), 'claude-cli')).toMatchObject({
      state: 'not-found',
      path: missing,
      setBy: 'CC_CLAUDE_BIN',
    })
  })

  it('a data folder not created yet is not-found with why, and CC_DATA is named', () => {
    const data = path.join(root, 'new data')
    expect(row(createMachine(data, hostEnv({ ...env, CC_DATA: data }, 'win32')).machineReport(), 'data')).toEqual({
      id: 'data',
      label: 'Command Center data',
      path: data,
      setBy: 'CC_DATA',
      state: 'not-found',
      reason: 'Not created yet; Command Center creates it on the first save',
    })
  })

  it('a missing CLI home is not-found', () => {
    expect(row(createMachine(folder('data'), hostEnv(env, 'win32')).machineReport(), 'claude-home')).toMatchObject({
      path: path.join(env.USERPROFILE!, '.claude'),
      state: 'not-found',
    })
  })
})

describe('terminal row', () => {
  const terminal = (extra: NodeJS.ProcessEnv) => row(createMachine(folder('data'), hostEnv({ ...env, ...extra }, 'win32')).machineReport(), 'terminal')

  it('prefers Windows Terminal, else Command Prompt', () => {
    const cmd = file(folder('System32'), 'cmd.exe')
    expect(terminal({ ComSpec: cmd })).toMatchObject({ state: 'found', path: cmd, reason: 'Windows Terminal not found; Command Prompt is used' })
    const wt = file(path.join(root, 'bin'), 'wt.exe')
    expect(terminal({ ComSpec: cmd })).toMatchObject({ state: 'found', path: wt, reason: 'Windows Terminal' })
    expect(terminal({})).toMatchObject({ state: 'found', path: wt })
  })

  it('neither found', () => {
    expect(terminal({})).toMatchObject({ state: 'not-found', path: '' })
  })

  it('CC_TERMINAL picks wt or cmd, and rejects anything else', () => {
    const cmd = file(folder('System32'), 'cmd.exe')
    file(path.join(root, 'bin'), 'wt.exe')
    expect(terminal({ ComSpec: cmd, CC_TERMINAL: 'cmd' })).toMatchObject({ state: 'found', path: cmd, setBy: 'CC_TERMINAL' })
    expect(terminal({ CC_TERMINAL: 'wt', PATH: '' })).toMatchObject({ state: 'not-found', setBy: 'CC_TERMINAL', reason: 'Windows Terminal not found' })
    expect(terminal({ CC_TERMINAL: 'powershell' })).toMatchObject({ state: 'not-found', setBy: 'CC_TERMINAL', reason: 'CC_TERMINAL must be wt or cmd' })
  })
})

describe('GET /api/machine and POST /api/machine/check', () => {
  it('serve the report, and Check again finds a CLI added since', async () => {
    const dataDir = folder('data')
    const server = createServer()
    const app = createApp({ dataDir, port: () => (server.address() as AddressInfo).port, env: { ...env, CC_DATA: dataDir } })
    server.on('request', (req, res) => app(req, res))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    try {
      const first = (await (await fetch(`${base}/api/machine`)).json()) as MachineReport
      expect(row(first, 'claude-cli').state).toBe('not-found')
      expect(row(first, 'data')).toMatchObject({ path: dataDir, setBy: 'CC_DATA', state: 'found' })
      const exe = file(path.join(root, 'bin'), 'claude.exe')
      const check = await fetch(`${base}/api/machine/check`, {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json' },
        body: '{}',
      })
      expect(check.status).toBe(200)
      expect(row((await check.json()) as MachineReport, 'claude-cli')).toMatchObject({ state: 'found', path: exe })
      expect(row((await (await fetch(`${base}/api/machine`)).json()) as MachineReport, 'claude-cli').state).toBe('found')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('Check again sits behind the localhost guard: no Origin gets 403', async () => {
    const dataDir = folder('data')
    const server = createServer()
    const app = createApp({ dataDir, port: () => (server.address() as AddressInfo).port, env })
    server.on('request', (req, res) => app(req, res))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    try {
      const res = await rawRequest(port, { method: 'POST', path: '/api/machine/check', headers: { 'content-type': 'application/json' }, body: '{}' })
      expect(res.status).toBe(403)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
