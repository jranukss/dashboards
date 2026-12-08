import { spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { removeSandbox } from '../fixtures/sandbox.ts'
import { assertIsolated, buildLaunchEnv, descendants, inspectProcess, isAlive, launchTarget, readPtyLog, waitForExit, withoutOrphans } from './launchEnv.ts'
import type { LaunchEnv } from './launchEnv.ts'
import { hasPrompt } from './prompt.ts'

const launched: LaunchEnv[] = []
const launch = (parent?: NodeJS.ProcessEnv) => {
  const made = buildLaunchEnv('default', parent)
  launched.push(made)
  return made
}
afterEach(() => {
  for (const { fixture } of launched.splice(0)) removeSandbox(fixture.root)
})

describe('T14.03 app e2e launch helper', () => {
  it('refuses to launch without a temp CC_DATA', () => {
    const { fixture } = launch()
    expect(() => assertIsolated({ CC_HOST_PIPE: 'x' }, fixture.root)).toThrow(/CC_DATA is not set/)
    expect(() => assertIsolated({ CC_DATA: '', CC_HOST_PIPE: 'x' }, fixture.root)).toThrow(/CC_DATA is not set/)
    expect(() => assertIsolated({ CC_DATA: path.join(fixture.root, '..', 'data'), CC_HOST_PIPE: 'x' }, fixture.root)).toThrow(/not inside/)
  })

  it('uses a fresh temp CC_DATA with the default store, whatever the parent sets', () => {
    const a = launch({ CC_DATA: 'C:/real/data' })
    const b = launch()
    expect(a.env.CC_DATA).toBe(a.fixture.dataDir)
    expect(a.env.CC_DATA).not.toBe(b.env.CC_DATA)
    expect(existsSync(path.join(a.fixture.dataDir, 'cc-store.json'))).toBe(true)
    expect(a.env.CC_CLAUDE_BIN).toBe(a.fixture.stub)
    expect(a.env.CC_FAKE_SDK).toBe('1')
    // The tray's test seam (T20.08).
    expect(a.env.CC_TEST).toBe('1')
  })

  it('gives Electron a user-data folder inside the temp folder, and keeps the real profile folder', () => {
    const a = launch({ USERPROFILE: 'C:/Users/someone' })
    expect(a.userDataDir.startsWith(a.fixture.root + path.sep)).toBe(true)
    expect(a.env.USERPROFILE).toBe('C:/Users/someone')
    expect(a.env.CC_CLAUDE_HOME).toBe(a.fixture.claudeHome)
  })

  it('sets a unique CC_HOST_PIPE', () => {
    const a = launch({ CC_HOST_PIPE: 'real' })
    const b = launch()
    expect(a.env.CC_HOST_PIPE).toBe(a.pipe)
    expect(a.pipe).not.toBe(b.pipe)
    expect(a.pipe).not.toBe('real')
    expect(a.pipe).toMatch(/^e2e-/)
  })

  it('T14.04 can leave the data folder empty, install a v1 folder, and start again on the same folder', () => {
    const a = buildLaunchEnv('none', { CC_V1_DATA: 'C:/real/v1' }, { v1: 'default' })
    launched.push(a)
    expect(existsSync(path.join(a.fixture.dataDir, 'cc-store.json'))).toBe(false)
    expect(a.env.CC_V1_DATA).toBe(path.join(a.fixture.root, 'v1 data'))
    expect(existsSync(path.join(a.env.CC_V1_DATA as string, 'cc-store.json'))).toBe(true)
    expect(buildLaunchEnv('default', { CC_V1_DATA: 'C:/real/v1' }).env.CC_V1_DATA).toBeUndefined()

    const again = buildLaunchEnv('none', process.env, { root: a.fixture.root })
    expect(again.fixture.dataDir).toBe(a.fixture.dataDir)
    expect(again.userDataDir).toBe(a.userDataDir)
  })

  it('gives each test its own CC_PTY_LOG; ptyLog() reads it or returns empty', () => {
    const a = launch()
    const b = launch()
    expect(a.env.CC_PTY_LOG).toBe(a.ptyLogPath)
    expect(a.ptyLogPath.startsWith(a.fixture.root + path.sep)).toBe(true)
    expect(a.ptyLogPath).not.toBe(b.ptyLogPath)
    expect(readPtyLog(a.ptyLogPath)).toBe('')
    writeFileSync(a.ptyLogPath, 'hello\n')
    expect(readPtyLog(a.ptyLogPath)).toBe('hello\n')
    expect(readPtyLog(b.ptyLogPath)).toBe('')
  })

  it('drops variables that would change what the app starts', () => {
    const { env } = launch({ ELECTRON_RUN_AS_NODE: '1', CC_PORT: '5280', CC_HOST_FAIL: '1', CC_HOST_FAIL_START: '1' })
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
    expect(env.CC_PORT).toBeUndefined()
    expect(env.CC_HOST_FAIL).toBeUndefined()
    expect(env.CC_HOST_FAIL_START).toBeUndefined()
  })

  it('T14.07 launches the built app, or the packaged executable named by CC_APP_PATH', () => {
    const root = path.resolve('C:/work/command-center')
    const user = path.resolve('C:/tmp/user-data')
    expect(launchTarget(root, {}, user)).toEqual({ args: [`--user-data-dir=${user}`, root], cwd: root })
    expect(launchTarget(root, { CC_APP_PATH: '' }, user)).toEqual({ args: [`--user-data-dir=${user}`, root], cwd: root })
    const exe = path.join(root, 'release', 'win-unpacked', 'Command Center.exe')
    expect(launchTarget(root, { CC_APP_PATH: exe }, user)).toEqual({ executablePath: exe, args: [`--user-data-dir=${user}`], cwd: root })
    // A relative path is read from the command-center folder, where `npm run e2e:app` runs.
    expect(launchTarget(root, { CC_APP_PATH: 'release/win-unpacked/Command Center.exe' }, user).executablePath).toBe(exe)
  })

  it('leaves out a process that started before the process its recorded parent id names now (Windows reuses ids, T19.06)', () => {
    const table = withoutOrphans([
      { child: 10, parent: 1, started: 100 },
      { child: 11, parent: 10, started: 200 },
      { child: 12, parent: 10, started: 50 },
      { child: 13, parent: 99, started: 300 },
      { child: 14, parent: 10, started: 0 },
    ])
    expect([...table]).toEqual([[10, 1], [11, 10], [13, 99], [14, 10]])
  })

  // A look at the process table takes seconds on Windows, so this test waits longer than the default.
  it('finds the processes below a pid and sees when they are gone', { timeout: 30_000 }, async () => {
    const idle = 'setInterval(() => {}, 1000)'
    const script = `const c = require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(idle)}], { stdio: 'ignore' }); console.log(c.pid); ${idle}`
    const parent = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'ignore'] })
    const pid = parent.pid as number
    const childPid = await new Promise<number>((resolve) => parent.stdout.once('data', (chunk: Buffer) => resolve(Number(chunk.toString()))))
    try {
      expect(await descendants(pid)).toEqual([childPid])
      expect(isAlive(childPid)).toBe(true)
    } finally {
      for (const p of [pid, childPid]) if (isAlive(p)) process.kill(p)
    }
    expect(await waitForExit(pid, 2000)).toBe(true)
    expect(await waitForExit(childPid, 2000)).toBe(true)
  })

  // A look at the process table takes seconds on Windows, so this test waits longer than the default.
  it('names a running process with its parent, and finds none for a pid that is gone', { timeout: 30_000 }, async () => {
    const found = await inspectProcess(process.pid)
    expect(found?.parent).toBe(process.ppid)
    expect(found?.label.startsWith(`${process.pid} (`)).toBe(true)
    expect(found?.label).toMatch(/node/i)
    const gone = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' })
    await new Promise((resolve) => gone.once('exit', resolve))
    expect(await inspectProcess(gone.pid as number)).toBeUndefined()
  })
})

describe('T19.05 the stub claude prompt in terminal output', () => {
  it('is the literal prompt, or the cursor-forward ConPTY draws in place of its space, and nothing else', () => {
    const esc = String.fromCharCode(27)
    const eol = String.fromCharCode(13, 10)
    expect(hasPrompt(`Stub Claude Code${eol}> `)).toBe(true)
    expect(hasPrompt(`cwd /x${eol}>${esc}[1C${esc}]0;node${String.fromCharCode(7)}`)).toBe(true)
    expect(hasPrompt(`Stub Claude Code${eol}cwd /x${eol}>`)).toBe(false)
    expect(hasPrompt(`>${esc}[2C`)).toBe(false)
  })
})
