import { rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { withFixtureEnv } from '../../tests/fixtures/sandbox.ts'
import { liveEntry, readRegistry } from './registry.ts'

const fixture = withFixtureEnv()
afterAll(() => rmSync(fixture.root, { recursive: true, force: true }))

describe('readRegistry', () => {
  it('AC 4: an entry whose pid is gone is not live', async () => {
    const entries = await readRegistry(fixture.claudeHome)
    expect(liveEntry(entries, 'fx-needs-input')).toBeUndefined()
    expect(liveEntry(entries, 'fx-half-written')?.pid).toBe(process.pid)
  })

  it('lists the entry of a running process with its busy flag', async () => {
    const entries = await readRegistry(fixture.claudeHome)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ pid: process.pid, sessionId: expect.any(String), status: 'busy' })
    expect(liveEntry(entries, entries[0].sessionId)).toBe(entries[0])
  })

  it('reads any status but busy as idle', async () => {
    const file = path.join(fixture.claudeHome, 'sessions', `${process.pid}.json`)
    writeFileSync(file, JSON.stringify({ pid: process.pid, sessionId: 'x', status: 'waiting' }))
    expect((await readRegistry(fixture.claudeHome))[0]).toMatchObject({ sessionId: 'x', status: 'idle' })
  })

  it('skips a file being written and an entry without a session id', async () => {
    const dir = path.join(fixture.claudeHome, 'sessions')
    writeFileSync(path.join(dir, 'torn.json'), '{"pid": 12')
    writeFileSync(path.join(dir, 'empty.json'), JSON.stringify({ pid: process.pid }))
    writeFileSync(path.join(dir, 'notes.txt'), 'x')
    const entries = await readRegistry(fixture.claudeHome)
    expect(entries.every((e) => e.pid === process.pid && e.sessionId)).toBe(true)
  })

  it('null and array files are skipped', async () => {
    const dir = path.join(fixture.claudeHome, 'sessions')
    writeFileSync(path.join(dir, 'odd.json'), 'null')
    writeFileSync(path.join(dir, 'arr.json'), '[]')
    const entries = await readRegistry(fixture.claudeHome)
    expect(entries.every((e) => e.pid === process.pid && e.sessionId)).toBe(true)
    expect(entries.length).toBeGreaterThan(0)
  })

  it('asks the given check which pids are alive', async () => {
    const entries = await readRegistry(fixture.claudeHome, (pid) => pid === 999999)
    expect(entries.map((e) => e.sessionId)).toEqual(['fx-needs-input'])
  })

  it('a pid that is not a process id is never live', async () => {
    writeFileSync(path.join(fixture.claudeHome, 'sessions', 'zero.json'), JSON.stringify({ pid: 0, sessionId: 'zero' }))
    expect(liveEntry(await readRegistry(fixture.claudeHome), 'zero')).toBeUndefined()
  })

  it('is empty when there is no sessions folder', async () => {
    expect(await readRegistry(path.join(fixture.root, 'nowhere'))).toEqual([])
  })
})
