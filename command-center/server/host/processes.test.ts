import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { childEnv, isAlive, killTree, processStartTime, spawnChild } from './processes.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-processes-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const collect = (child: ReturnType<typeof spawnChild>) =>
  new Promise<{ out: string; code: number | null }>((resolve) => {
    let out = ''
    child.stdout?.on('data', (d) => (out += d))
    child.on('close', (code) => resolve({ out, code }))
  })

describe('childEnv', () => {
  it('T01.06 strips the three Claude Code markers and keeps the rest', () => {
    const env = childEnv({ CLAUDECODE: '1', claude_code_entrypoint: 'cli', CLAUDE_CODE_SSE_PORT: '5', PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
    expect(env).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
  })

  it('T01.06 spawnChild gives its child none of them, even when the server has them', async () => {
    const script = path.join(root, 'env.mjs')
    writeFileSync(script, 'console.log(JSON.stringify([process.env.CLAUDECODE, process.env.CLAUDE_CODE_ENTRYPOINT, process.env.CLAUDE_CODE_SSE_PORT, process.env.KEEP]))')
    const env = { ...process.env, CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'x', CLAUDE_CODE_SSE_PORT: '9', KEEP: 'yes' }
    const { out } = await collect(spawnChild(script, [], { env }))
    expect(JSON.parse(out)).toEqual([null, null, null, 'yes'])
  })
})

describe('spawnChild', () => {
  it('runs a .mjs file with Node, passes arguments as given, and feeds stdin', async () => {
    const script = path.join(root, 'echo.mjs')
    writeFileSync(script, "let s=''; process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify({args:process.argv.slice(2),s})))")
    const { out, code } = await collect(spawnChild(script, ['a b', '&c', '%PATH%'], { stdin: 'hello' }))
    expect(code).toBe(0)
    expect(JSON.parse(out)).toEqual({ args: ['a b', '&c', '%PATH%'], s: 'hello' })
  })

  it('a missing program emits error and does not crash', async () => {
    const child = spawnChild(path.join(root, 'nope.exe'), [])
    const error = await new Promise<NodeJS.ErrnoException>((resolve) => child.once('error', resolve))
    expect(error.code).toBe('ENOENT')
  })
})

describe('killTree and isAlive', () => {
  it('T01.06 killTree ends a child and its grandchild', async () => {
    const grandchild = path.join(root, 'grandchild.mjs')
    writeFileSync(grandchild, 'setInterval(() => {}, 1000)')
    const parent = path.join(root, 'parent.mjs')
    writeFileSync(
      parent,
      `import { spawn } from 'node:child_process'
const g = spawn(process.execPath, [${JSON.stringify(grandchild)}], { stdio: 'ignore' })
console.log(g.pid)
setInterval(() => {}, 1000)`,
    )
    const child = spawnChild(parent, [])
    const grandPid = await new Promise<number>((resolve) => child.stdout?.once('data', (d) => resolve(Number(String(d).trim()))))
    expect(isAlive(child.pid!)).toBe(true)
    expect(isAlive(grandPid)).toBe(true)
    expect(await killTree(child.pid!)).toBe(true)
    await new Promise((r) => setTimeout(r, 300))
    expect(isAlive(child.pid!)).toBe(false)
    expect(isAlive(grandPid)).toBe(false)
  })

  it('isAlive is false for a process that ended, and killTree refuses a bad pid', async () => {
    const p = spawn(process.execPath, ['-e', ''])
    await new Promise((r) => p.on('close', r))
    expect(isAlive(p.pid!)).toBe(false)
    expect(isAlive(0)).toBe(false)
    expect(await killTree(-1)).toBe(false)
    expect(await killTree(p.pid!)).toBe(false)
  })
})

// PowerShell start-up is slow under load, so these two get more than the default 5 s.
const SLOW_LOOKUP_MS = 20_000

describe('processStartTime', () => {
  it('reads when a live process started, within a few seconds of now for one just spawned', async () => {
    const before = Date.now()
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
    try {
      await new Promise((resolve) => child.once('spawn', resolve))
      const started = await processStartTime(child.pid!)
      expect(started).toBeGreaterThan(before - 3000)
      expect(started).toBeLessThan(Date.now() + 3000)
    } finally {
      child.kill()
    }
  }, SLOW_LOOKUP_MS)

  it('is undefined for a process that is gone and for ids that are not processes (negative)', async () => {
    expect(await processStartTime(2 ** 22 - 3)).toBeUndefined()
    expect(await processStartTime(0)).toBeUndefined()
    expect(await processStartTime(-5)).toBeUndefined()
  }, SLOW_LOOKUP_MS)
})
