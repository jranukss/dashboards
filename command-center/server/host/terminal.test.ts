import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { hostEnv } from './paths.ts'
import { openTerminal } from './terminal.ts'
import type { ChildProcess, SpawnOptions } from 'node:child_process'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-terminal-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const folder = path.join(root, 'project folder')
mkdirSync(folder)
const bin = path.join(root, 'bin')
mkdirSync(bin)
const wt = path.join(bin, 'wt.exe')
const cmd = path.join(bin, 'cmd.exe')
writeFileSync(wt, '')
writeFileSync(cmd, '')
const claude = path.join(root, 'claude.exe')

type Behaviour = 'alive' | 'error' | { exit: number }
interface Call {
  exe: string
  args: string[]
  options: SpawnOptions
}

/** A spawn that records what it was asked to start and plays the behaviour named for that program. */
function fakeSpawn(behaviour: Record<string, Behaviour>) {
  const calls: Call[] = []
  const spawn = (exe: string, args: string[], options: SpawnOptions): ChildProcess => {
    calls.push({ exe, args, options })
    const child = new EventEmitter() as ChildProcess
    child.unref = () => child
    const how = behaviour[path.basename(exe)] ?? 'alive'
    setImmediate(() => {
      if (how === 'error') child.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }))
      else if (how !== 'alive') child.emit('exit', how.exit)
    })
    return child
  }
  return { calls, spawn }
}

const host = (env: Record<string, string> = {}) => hostEnv({ PATH: bin, ComSpec: cmd, SystemRoot: root, ...env }, 'win32')

describe('openTerminal', () => {
  it('T01.06 uses Windows Terminal first, with the folder and the command', async () => {
    const { calls, spawn } = fakeSpawn({})
    const result = await openTerminal(folder, [claude, '--resume', 'abc'], undefined, { host: host(), spawn })
    expect(result).toEqual({ ok: true, terminal: 'wt', name: 'Windows Terminal' })
    expect(calls).toHaveLength(1)
    expect(calls[0].exe).toBe(wt)
    expect(calls[0].args).toEqual(['-d', expect.stringContaining('project folder'), claude, '--resume', 'abc'])
    expect(calls[0].options).toMatchObject({ detached: true, stdio: 'ignore' })
  })

  it('T08.02 with CC_OPENER_LOG set, the command is recorded and no window is started', async () => {
    const { calls, spawn } = fakeSpawn({})
    const log = path.join(root, 'opener.log')
    const result = await openTerminal(folder, [claude, '--resume', 'abc'], undefined, { host: host({ CC_OPENER_LOG: log }), spawn })
    expect(result.ok).toBe(true)
    expect(calls).toHaveLength(0)
    expect(JSON.parse(readFileSync(log, 'utf8'))).toMatchObject({ target: 'terminal', argv: [claude, '--resume', 'abc'] })
  })

  it('T01.06 falls back to cmd.exe when wt.exe is not found, and says which one it used', async () => {
    const { calls, spawn } = fakeSpawn({})
    const result = await openTerminal(folder, [claude, '--resume', 'a b'], undefined, { host: host({ PATH: '' }), spawn })
    expect(result).toEqual({ ok: true, terminal: 'cmd', name: 'Command Prompt' })
    expect(calls[0].exe).toBe(cmd)
    expect(calls[0].options.windowsVerbatimArguments).toBe(true)
    expect(calls[0].options.cwd).toContain('project folder')
    expect(calls[0].args).toEqual(['/d', '/c', `start "" "${cmd}" /k ""${claude}" "--resume" "a b""`])
  })

  it('T01.06 a terminal that exits within the window moves on to the next, and the final error names both', async () => {
    const { calls, spawn } = fakeSpawn({ 'wt.exe': { exit: 1 }, 'cmd.exe': { exit: 1 } })
    const result = await openTerminal(folder, [claude], undefined, { host: host(), spawn })
    expect(calls.map((c) => path.basename(c.exe))).toEqual(['wt.exe', 'cmd.exe'])
    expect(result.ok).toBe(false)
    const reason = result.ok ? '' : result.reason
    expect(reason).toContain('No terminal found: install Windows Terminal, or check cmd.exe is on PATH')
    expect(reason).toContain('Windows Terminal: it exited at once with code 1')
    expect(reason).toContain('Command Prompt: it exited at once with code 1')
  })

  it('moves on when wt.exe fails to start, and treats a clean exit of cmd /c start as opened', async () => {
    const { spawn } = fakeSpawn({ 'wt.exe': 'error', 'cmd.exe': { exit: 0 } })
    expect(await openTerminal(folder, [claude], undefined, { host: host(), spawn })).toMatchObject({ ok: true, terminal: 'cmd' })
  })

  it('T01.06 wt.exe exiting with 0 after it hands the window to Windows Terminal is opened, not a failure', async () => {
    const { calls, spawn } = fakeSpawn({ 'wt.exe': { exit: 0 } })
    expect(await openTerminal(folder, [claude], undefined, { host: host(), spawn })).toMatchObject({ ok: true, terminal: 'wt' })
    expect(calls).toHaveLength(1)
  })

  it('names both terminals when neither exists', async () => {
    const { calls, spawn } = fakeSpawn({})
    const result = await openTerminal(folder, [claude], undefined, { host: host({ PATH: '', ComSpec: path.join(root, 'none.exe') }), spawn })
    expect(calls).toHaveLength(0)
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('Windows Terminal: not found; Command Prompt: not found') })
  })

  it('T01.06 refuses an empty argv or a relative executable before spawning', async () => {
    const { calls, spawn } = fakeSpawn({})
    for (const argv of [[], ['claude', '--resume'], ['.\\claude.exe'], [''], [claude, 'a\nb']]) {
      expect(await openTerminal(folder, argv, undefined, { host: host(), spawn })).toMatchObject({ ok: false })
    }
    expect(await openTerminal(path.join(root, 'missing'), [claude], undefined, { host: host(), spawn })).toMatchObject({ ok: false, reason: expect.stringContaining('missing') })
    expect(await openTerminal('relative', [claude], undefined, { host: host(), spawn })).toMatchObject({ ok: false })
    expect(calls).toHaveLength(0)
  })

  it('CC_TERMINAL allows that terminal only, and the preference sets the order', async () => {
    const forced = fakeSpawn({ 'cmd.exe': 'error' })
    const result = await openTerminal(folder, [claude], undefined, { host: host({ CC_TERMINAL: 'cmd' }), spawn: forced.spawn })
    expect(result).toMatchObject({ ok: false })
    expect(forced.calls.map((c) => path.basename(c.exe))).toEqual(['cmd.exe'])
    const preferred = fakeSpawn({})
    await openTerminal(folder, [claude], 'cmd', { host: host(), spawn: preferred.spawn })
    expect(path.basename(preferred.calls[0].exe)).toBe('cmd.exe')
  })

  it('does not pass a quote or a percent sign through cmd.exe', async () => {
    const { calls, spawn } = fakeSpawn({ 'wt.exe': 'error' })
    const result = await openTerminal(folder, [claude, '%PATH%'], undefined, { host: host(), spawn })
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('Command Prompt: the command has a character that cmd.exe cannot pass on safely') })
    expect(calls).toHaveLength(1)
  })

  it('T01.06 skips cmd.exe for & | < > ^ ( ) " % at every argument position, argv[0] included', async () => {
    for (const bad of ['&', '|', '<', '>', '^', '(', ')', '"', '%']) {
      for (const position of [0, 1, 2]) {
        const argv = [claude, 'one', 'two']
        argv[position] = position === 0 ? `${claude}${bad}echo INJECTED` : `x${bad}echo INJECTED y`
        const { calls, spawn } = fakeSpawn({})
        const result = await openTerminal(folder, argv, undefined, { host: host({ CC_TERMINAL: 'cmd' }), spawn })
        expect(result, `${bad} at ${position}`).toMatchObject({ ok: false, reason: expect.stringContaining('cannot pass on safely') })
        expect(calls).toHaveLength(0)
      }
    }
  })

  it('skips cmd.exe when the resolved cmd.exe path itself has a shell character', async () => {
    const odd = path.join(bin, 'a&b')
    mkdirSync(odd, { recursive: true })
    const oddCmd = path.join(odd, 'cmd.exe')
    writeFileSync(oddCmd, '')
    const { calls, spawn } = fakeSpawn({})
    const result = await openTerminal(folder, [claude], undefined, { host: host({ CC_TERMINAL: 'cmd', ComSpec: oddCmd }), spawn })
    expect(result).toMatchObject({ ok: false })
    expect(calls).toHaveLength(0)
  })

  it('T01.06 the line passed to cmd.exe keeps every allowed argument whole (run without a window)', async () => {
    const real = process.env.ComSpec ?? 'C:\\Windows\\System32\\cmd.exe'
    const tricky = ['a b', '  spaced  ', "it's", '!z', '$x', 'C:\\back\\slash\\', 'tab here', '--flag=1,2;3', '[x]{y}', 'é✓']
    const { calls, spawn } = fakeSpawn({})
    const script = path.join(root, 'argv.mjs')
    writeFileSync(script, 'console.log(JSON.stringify(process.argv.slice(2)))')
    const argv = [process.execPath, script, ...tricky]
    await openTerminal(folder, argv, undefined, { host: host({ CC_TERMINAL: 'cmd', ComSpec: cmd }), spawn })
    const prefix = `start "" "${cmd}" /k `
    const line = calls[0].args[2]
    expect(line.startsWith(prefix)).toBe(true)
    // The same command line, run by the real cmd.exe with `start "" "<cmd>" /k` replaced by nothing, so no window opens.
    const run = spawnSync(real, ['/d', '/c', line.slice(prefix.length)], { windowsVerbatimArguments: true, encoding: 'utf8' })
    expect(JSON.parse(run.stdout)).toEqual(tricky)
  })

  it('removes the Claude Code markers from the terminal environment', async () => {
    const { calls, spawn } = fakeSpawn({})
    await openTerminal(folder, [claude], undefined, { host: host({ CLAUDECODE: '1', KEEP: 'y' }), spawn })
    expect(calls[0].options.env).toMatchObject({ KEEP: 'y' })
    expect(calls[0].options.env).not.toHaveProperty('CLAUDECODE')
  })
})
