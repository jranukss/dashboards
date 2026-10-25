import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { desktopData, hostEnv } from '../host/paths.ts'
import { withFixtureEnv } from '../../tests/fixtures/sandbox.ts'
import { listDesktopRecords, listDesktopTranscripts } from './desktop.ts'

const fixture = withFixtureEnv()
afterAll(() => rmSync(fixture.root, { recursive: true, force: true }))

const ASKED = 'local_8e2d6b14-5c7a-4f90-b3e8-1a4c9f6d7e25'
const recordsDir = path.join(fixture.desktop, 'claude-code-sessions', 'a1', 'o1')

describe('listDesktopRecords', () => {
  it('reads the classic layout', async () => {
    const records = await listDesktopRecords(fixture.desktop)
    expect(records.map((r) => r.cliSessionId).sort()).toEqual(['fx-asked', 'fx-desktop-stalled', 'fx-finished'])
    expect(records.find((r) => r.sessionId === ASKED)).toEqual({
      sessionId: ASKED,
      cliSessionId: 'fx-asked',
      cwd: fixture.projectDir,
      createdAt: 1792400700000,
      lastActivityAt: 1792400760000,
      title: 'Pick a date library',
    })
  })

  it('AC 5: finds the records in the Microsoft Store (MSIX) layout', async () => {
    const host = hostEnv({ APPDATA: path.join(fixture.root, 'no-roaming'), LOCALAPPDATA: fixture.msixLocalAppData }, 'win32')
    const data = desktopData(host)
    expect(data.state).toBe('found')
    expect(data.path).toContain('Claude_fx')
    const records = await listDesktopRecords(data.path)
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ sessionId: ASKED, cliSessionId: 'fx-asked', cwd: fixture.projectDir })
  })

  it('is empty when the folder is missing', async () => {
    expect(await listDesktopRecords(path.join(fixture.root, 'nowhere'))).toEqual([])
  })

  it('goes at most four folders deep', async () => {
    const deep = path.join(fixture.root, 'deep')
    const body = (n: number) => JSON.stringify({ sessionId: `local_00000000-0000-0000-0000-00000000000${n}`, cliSessionId: `d${n}` })
    const four = path.join(deep, 'claude-code-sessions', 'a', 'b', 'c', 'd')
    mkdirSync(path.join(four, 'e'), { recursive: true })
    writeFileSync(path.join(four, 'local_00000000-0000-0000-0000-000000000004.json'), body(4))
    writeFileSync(path.join(four, 'e', 'local_00000000-0000-0000-0000-000000000005.json'), body(5))
    expect((await listDesktopRecords(deep)).map((r) => r.cliSessionId)).toEqual(['d4'])
  })

  it('ignores files that are not records and records without a session id', async () => {
    writeFileSync(path.join(recordsDir, 'notes.json'), '{"sessionId":"local_x"}')
    writeFileSync(path.join(recordsDir, 'local_00000000-0000-0000-0000-0000000000aa.json'), '{"cliSessionId":"orphan"}')
    expect((await listDesktopRecords(fixture.desktop)).some((r) => r.cliSessionId === 'orphan' || r.sessionId === 'local_x')).toBe(false)
  })

  it('keeps the last good version of a record while the app rewrites it, and picks up the finished write', async () => {
    const file = path.join(recordsDir, `${ASKED}.json`)
    const original = (await listDesktopRecords(fixture.desktop)).find((r) => r.sessionId === ASKED)!
    writeFileSync(file, '{"sessionId": "local_8e2d6b14-5c7a-4f90-b3e8-1a4')
    expect((await listDesktopRecords(fixture.desktop)).find((r) => r.sessionId === ASKED)).toEqual(original)
    writeFileSync(file, JSON.stringify({ ...original, lastActivityAt: 1792400999000 }))
    utimesSync(file, new Date(), new Date(Date.now() + 5000))
    expect((await listDesktopRecords(fixture.desktop)).find((r) => r.sessionId === ASKED)?.lastActivityAt).toBe(1792400999000)
  })

  it('sees a record added to a folder, and drops one that is deleted', async () => {
    const name = 'local_00000000-0000-0000-0000-0000000000bb.json'
    const file = path.join(recordsDir, name)
    writeFileSync(file, JSON.stringify({ sessionId: name.slice(0, -5), cliSessionId: 'added' }))
    utimesSync(recordsDir, new Date(), new Date(Date.now() + 10_000))
    expect((await listDesktopRecords(fixture.desktop)).some((r) => r.cliSessionId === 'added')).toBe(true)
    rmSync(file)
    utimesSync(recordsDir, new Date(), new Date(Date.now() + 20_000))
    expect((await listDesktopRecords(fixture.desktop)).some((r) => r.cliSessionId === 'added')).toBe(false)
  })
})

describe('listDesktopTranscripts', () => {
  it('lists the transcripts the desktop app started, with their folder', async () => {
    const found = await listDesktopTranscripts(0, fixture.claudeHome)
    expect(found.map((t) => t.id).sort()).toEqual(['fx-asked', 'fx-desktop-stalled', 'fx-finished'])
    expect(found.every((t) => t.cwd === fixture.projectDir && t.bornAt > 0)).toBe(true)
  })

  it('leaves out transcripts older than the launch', async () => {
    expect(await listDesktopTranscripts(Date.now() + 60_000, fixture.claudeHome)).toEqual([])
  })

  it('tolerates a transcript whose first line is still being written', async () => {
    const dir = path.join(fixture.claudeHome, 'projects', 'extra')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'half.jsonl'), '{"entrypoint":"claude-desktop","cwd":"C:\\\\x')
    expect((await listDesktopTranscripts(0, fixture.claudeHome)).some((t) => t.id === 'half')).toBe(false)
  })

  it('is empty when there is no projects folder', async () => {
    expect(await listDesktopTranscripts(0, path.join(fixture.root, 'nowhere'))).toEqual([])
  })
})
