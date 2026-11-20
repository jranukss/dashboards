import { spawn } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { removeSandbox } from '../fixtures/sandbox.ts'
import { assertIsolated, buildLaunchEnv, descendants, isAlive, readPtyLog, waitForExit } from './launchEnv.ts'
import type { LaunchEnv } from './launchEnv.ts'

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
    const { env } = launch({ ELECTRON_RUN_AS_NODE: '1', CC_PORT: '5280', CC_HOST_FAIL: '1' })
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
    expect(env.CC_PORT).toBeUndefined()
    expect(env.CC_HOST_FAIL).toBeUndefined()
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
})
