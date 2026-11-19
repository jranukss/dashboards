import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json' with { type: 'json' }
import { STUB_CLAUDE } from '../../tests/fixtures/sandbox.ts'
import { CLAUDE_MIN_VERSION, SDK_VERSION, compareVersions, createCliVersionCheck, readCliVersion } from './version.ts'

const roots: string[] = []
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })))

describe('Claude Code version', () => {
  it('T15.02 the minimum follows the pinned SDK', () => {
    expect(SDK_VERSION).toBe(pkg.dependencies['@anthropic-ai/claude-agent-sdk'])
    expect(CLAUDE_MIN_VERSION).toBe('2.1.318')
  })

  it('T15.02 compares dotted numbers, not text', () => {
    expect(compareVersions('2.1.100', '2.1.318')).toBe(-1)
    expect(compareVersions('2.1.328', '2.1.318')).toBe(1)
    expect(compareVersions('2.1.318', '2.1.318')).toBe(0)
    expect(compareVersions('2.10.0', '2.9.9')).toBe(1)
  })

  it('T15.02 older CLI gives old, a current one gives ok (AC 6)', async () => {
    expect(await readCliVersion(STUB_CLAUDE, { ...process.env, CC_STUB_VERSION: '2.1.1' })).toEqual({ state: 'old', version: '2.1.1', minimum: '2.1.318' })
    expect(await readCliVersion(STUB_CLAUDE, { ...process.env, CC_STUB_VERSION: '2.1.328' })).toEqual({ state: 'ok', version: '2.1.328', minimum: '2.1.318' })
  })

  it('T15.02 a CLI that prints nothing useful or does not exist is unreadable', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-version-'))
    roots.push(dir)
    const odd = path.join(dir, 'odd.mjs')
    writeFileSync(odd, "console.log('hello')\n")
    expect((await readCliVersion(odd)).state).toBe('unreadable')
    expect((await readCliVersion(path.join(dir, 'missing.exe'))).state).toBe('unreadable')
  })

  it('T15.02 a --version that hangs is cut off at the limit', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-version-'))
    roots.push(dir)
    const hang = path.join(dir, 'hang.mjs')
    writeFileSync(hang, 'setInterval(() => {}, 1000)\n')
    const started = Date.now()
    expect((await readCliVersion(hang, process.env, 300)).state).toBe('unreadable')
    expect(Date.now() - started).toBeLessThan(5000)
  })

  it('T15.02 the check has nothing while the CLI is missing (AC 6)', async () => {
    const check = createCliVersionCheck(async () => ({ state: 'ok', version: '2.1.328', minimum: '2.1.318' }))
    expect(check.current()).toBeUndefined()
    await check.refresh('claude')
    expect(check.current()?.state).toBe('ok')
    await check.refresh(undefined)
    expect(check.current()).toBeUndefined()
  })
})
