import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { findBash } from '../../../tests/bash.ts'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { MARKER, REASON, hookCommand, install } from './install.ts'

const root = tempFolder('cc-hooks-command-')
afterAll(() => removeSandbox(root))

const NODE = 'C:\\Program Files\\nodejs\\node.exe'
const SCRIPT = 'C:\\cc data\\hooks\\cc-hook.mjs'

describe('hookCommand', () => {
  it('T12.03 hookCommand escapes $, backtick and backslash for Git Bash', () => {
    const script = (file: string) => hookCommand(NODE, file).slice(`"${NODE}" `.length)
    expect(hookCommand(NODE, SCRIPT)).toBe(`"C:\\Program Files\\nodejs\\node.exe" "C:\\cc data\\hooks\\cc-hook.mjs" ${MARKER}`)
    expect(script('C:\\cc $HOME\\h.mjs')).toBe(`"C:\\cc \\$HOME\\h.mjs" ${MARKER}`)
    expect(script('C:\\cc `x`\\h.mjs')).toBe(`"C:\\cc \\\`x\\\`\\h.mjs" ${MARKER}`)
    // A backslash before a $ is doubled, so bash sees a backslash and then the escaped dollar.
    expect(script('C:\\a\\$b\\h.mjs')).toBe(`"C:\\a\\\\\\$b\\h.mjs" ${MARKER}`)
    expect(script('C:\\a\\`b\\h.mjs')).toBe(`"C:\\a\\\\\\\`b\\h.mjs" ${MARKER}`)
    // A last backslash must not escape the closing quote.
    expect(script('C:\\cc data\\')).toBe(`"C:\\cc data\\\\" ${MARKER}`)
    // A backslash before another one would collapse to one in bash (a network path).
    expect(script('\\\\host\\share\\h.mjs')).toBe(`"\\\\\\host\\share\\h.mjs" ${MARKER}`)
    expect(hookCommand('/usr/bin/node', '/data/cc $x/h.mjs')).toBe(`"/usr/bin/node" "/data/cc \\$x/h.mjs" ${MARKER}`)
  })

  it('T12.03 hookCommand refuses a path with a quote or a line break', () => {
    expect(() => hookCommand(NODE, 'C:\\a"b\\h.mjs')).toThrow()
    expect(() => hookCommand('C:\\a\nb\\node.exe', SCRIPT)).toThrow()
    expect(() => hookCommand(NODE, 'C:\\a\rb\\h.mjs')).toThrow()
  })

  it('T12.03 install writes nothing and records why when a path has a quote (AC 7, negative)', async () => {
    const home = path.join(root, 'refuse', 'claude')
    mkdirSync(home, { recursive: true })
    writeFileSync(path.join(home, 'settings.json'), '{"model":"opus"}')
    const dataDir = path.join(root, 'refuse', 'data')
    const record = await install({ claudeHome: home, dataDir, node: 'C:\\a"b\\node.exe', port: 5280 })
    expect(record).toMatchObject({ state: 'failed', reason: REASON.unwritable })
    expect(existsSync(dataDir)).toBe(false)
  })
})

const bash = findBash()
if (!bash) console.warn('T12.03 hookCommand runs through Git Bash: skipped, no Git Bash found (where bash, C:\\Program Files\\Git\\bin\\bash.exe)')

describe('hookCommand through Git Bash', () => {
  it.skipIf(!bash)('T12.03 hookCommand runs through Git Bash', () => {
    const dir = path.join(root, 'cc $HOME `x` dir')
    mkdirSync(dir)
    const probe = path.join(dir, 'probe.mjs')
    writeFileSync(probe, 'console.log(JSON.stringify(process.argv.slice(1)))\n')
    const run = spawnSync(bash!, ['-c', hookCommand(process.execPath, probe)], { encoding: 'utf8', input: '{}' })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    const [script, ...args] = JSON.parse(run.stdout) as string[]
    expect(args).toEqual([MARKER])
    expect(path.normalize(script)).toBe(path.normalize(probe))
  })

  it.skipIf(!bash)('T14.06 the app form sets ELECTRON_RUN_AS_NODE for the script and quotes its paths', () => {
    const dir = path.join(root, 'cc $HOME `y` dir')
    mkdirSync(dir)
    const probe = path.join(dir, 'probe.mjs')
    writeFileSync(probe, 'console.log(JSON.stringify([process.env.ELECTRON_RUN_AS_NODE, ...process.argv.slice(1)]))\n')
    const run = spawnSync(bash!, ['-c', hookCommand(process.execPath, probe, true)], { encoding: 'utf8', input: '{}' })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    const [flag, script, ...args] = JSON.parse(run.stdout) as string[]
    expect(flag).toBe('1')
    expect(args).toEqual([MARKER])
    expect(path.normalize(script)).toBe(path.normalize(probe))
  })
})
