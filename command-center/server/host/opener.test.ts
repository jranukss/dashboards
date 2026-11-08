import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { open } from './opener.ts'
import { hostEnv } from './paths.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-opener-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('open', () => {
  it.skipIf(process.platform !== 'win32')('answers a link past the command-line limit with a reason written for Juan, instead of throwing (BUG-064)', async () => {
    const result = await open(`claude://code/new?q=${'a'.repeat(40_000)}`, { host: hostEnv({}, 'win32'), opener: process.execPath })
    expect(result).toEqual({ ok: false, reason: "Couldn't open it: the task is too long for Claude desktop to open. Shorten its details" })
  })

  it('T01.06 CC_OPENER_LOG records the exact target and launches nothing', async () => {
    const log = path.join(root, 'opener.log')
    writeFileSync(log, '')
    const host = hostEnv({ CC_OPENER_LOG: log })
    const targets = ['claude://x?a=1&b=2', 'https://example.com/a b?q=100%25&r=x', 'C:\\Users\\Juan Ramirez\\My Folder']
    for (const target of targets) expect(await open(target, { host })).toEqual({ ok: true })
    const lines = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(lines.map((l) => l.target)).toEqual(targets)
    expect(Date.parse(lines[0].at)).not.toBeNaN()
  })

  it('T01.06 a missing opener returns a reason instead of crashing', async () => {
    const result = await open('https://example.com', { host: hostEnv({}), opener: path.join(root, 'no-such-opener.exe') })
    expect(result).toMatchObject({ ok: false })
    expect(result.ok === false && result.reason).toContain('no-such-opener.exe was not found')
  })

  it('refuses an empty target and one with a quote or a control character', async () => {
    const host = hostEnv({ CC_OPENER_LOG: path.join(root, 'never.log') })
    for (const target of ['', 'a"b', 'a\nb']) expect(await open(target, { host })).toMatchObject({ ok: false })
  })

  it('reports an unwritable log', async () => {
    const result = await open('x', { host: hostEnv({ CC_OPENER_LOG: path.join(root, 'no', 'such', 'dir.log') }) })
    expect(result).toMatchObject({ ok: false })
  })
})
