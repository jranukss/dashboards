import { mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { claudeSession } from '../../../tests/store-builders.ts'
import { homeOfTranscript, sameHome, sessionOfEvent } from './account.ts'

const root = tempFolder('cc hook account ')
afterAll(() => removeSandbox(root))

describe('sessionOfEvent', () => {
  const sessions = [claudeSession({ id: 'app-1', claudeSessionId: 'cli-1', accountId: 'acc-work0001' }), claudeSession({ id: 'app-2', claudeSessionId: 'cli-2', accountId: 'system' })]

  it('T21.04 names the record by CC_APP_SESSION first, then by Claude session id, whatever the transcript path says', () => {
    expect(sessionOfEvent(sessions, { appSession: 'app-1', sessionId: 'cli-new' })?.accountId).toBe('acc-work0001')
    expect(sessionOfEvent(sessions, { appSession: 'app-1', sessionId: 'cli-2' })?.id).toBe('app-1')
    expect(sessionOfEvent(sessions, { sessionId: 'cli-2' })?.accountId).toBe('system')
  })

  it('T21.04 finds nothing for an unknown session id with no app session, or an app session that is not there (AC 7, negative)', () => {
    expect(sessionOfEvent(sessions, { sessionId: 'unknown' })).toBeUndefined()
    expect(sessionOfEvent(sessions, { appSession: 'app-gone', sessionId: 'unknown' })).toBeUndefined()
  })
})

describe('homeOfTranscript', () => {
  it('T21.04 is the folder three levels above the transcript when the middle one is projects', () => {
    const home = path.join(root, 'a home')
    expect(homeOfTranscript(path.join(home, 'projects', 'C--p', 'x.jsonl'))).toBe(home)
  })

  it('T21.04 is undefined for any other shape', () => {
    expect(homeOfTranscript(path.join(root, 'elsewhere', 'C--p', 'x.jsonl'))).toBeUndefined()
    expect(homeOfTranscript('x.jsonl')).toBeUndefined()
  })
})

describe('sameHome', () => {
  it('T21.04 is true for one folder written two ways, and ignores case on Windows only', () => {
    const home = path.join(root, 'Same Home')
    expect(sameHome(home, path.join(home, '..', 'Same Home'))).toBe(true)
    expect(sameHome(home, home.toUpperCase(), 'win32')).toBe(true)
    expect(sameHome(home, home.toUpperCase(), 'linux')).toBe(false)
  })

  it('T21.04 is true when both reach one projects folder through a link (shared history), false for separate folders', () => {
    const system = path.join(root, 'system')
    const account = path.join(root, 'account')
    const apart = path.join(root, 'apart')
    mkdirSync(path.join(system, 'projects'), { recursive: true })
    mkdirSync(account, { recursive: true })
    mkdirSync(path.join(apart, 'projects'), { recursive: true })
    symlinkSync(path.join(system, 'projects'), path.join(account, 'projects'), 'junction')
    expect(sameHome(system, account)).toBe(true)
    expect(sameHome(system, apart)).toBe(false)
    expect(sameHome(system, path.join(root, 'not-made'))).toBe(false)
  })
})
