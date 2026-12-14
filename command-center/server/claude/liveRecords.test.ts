import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { removeSandbox, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { readLiveRecords } from './liveRecords.ts'

const root = tempFolder('cc live records ')
afterAll(() => removeSandbox(root))

const home = (name: string) => path.join(root, name)
const record = (name: string, pid: number, body: object | string) => {
  mkdirSync(path.join(home(name), 'sessions'), { recursive: true })
  writeFileSync(path.join(home(name), 'sessions', `${pid}.json`), typeof body === 'string' ? body : JSON.stringify(body))
}
const alive = (pid: number) => pid !== 4040

describe('readLiveRecords (T21.04 AC 5)', () => {
  record('system', 101, { sessionId: 'cli-system', status: 'idle' })
  record('work', 202, { sessionId: 'cli-work', status: 'busy' })

  it('reads sessions from every home, in the order of the homes', async () => {
    expect(await readLiveRecords([home('system'), home('work')], alive)).toEqual([
      { pid: 101, home: home('system'), sessionId: 'cli-system', status: 'idle' },
      { pid: 202, home: home('work'), sessionId: 'cli-work', status: 'busy' },
    ])
  })

  it('reports a record that exists only in an account home', async () => {
    expect((await readLiveRecords([home('system-empty'), home('work')], alive)).map((r) => r.pid)).toEqual([202])
  })

  it('skips a home that is not made yet (CR21.01-02), a pid that is gone, a name that is not a pid and a file that does not parse', async () => {
    record('stale', 4040, { sessionId: 'cli-stale' })
    record('stale', 5050, 'not json')
    writeFileSync(path.join(home('stale'), 'sessions', 'notes.json'), '{}')
    expect(await readLiveRecords([home('not-made-yet'), home('stale'), home('system')], alive)).toEqual([{ pid: 101, home: home('system'), sessionId: 'cli-system', status: 'idle' }])
  })

  it('reads a sessions folder once when two homes reach it through a link', async () => {
    mkdirSync(home('linked'), { recursive: true })
    symlinkSync(path.join(home('work'), 'sessions'), path.join(home('linked'), 'sessions'), 'junction')
    expect((await readLiveRecords([home('work'), home('linked')], alive)).map((r) => r.pid)).toEqual([202])
  })
})
