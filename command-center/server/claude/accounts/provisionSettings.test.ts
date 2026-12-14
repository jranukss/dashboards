import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { mergeState, sharedState, syncSettings } from './provisionSettings.ts'

const root = tempFolder('cc provision settings ')
afterAll(() => removeSandbox(root))

let n = 0
let source: string
let target: string
let record: string
const write = (file: string, value: unknown) => writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value))
const read = () => JSON.parse(readFileSync(target, 'utf8')) as Record<string, unknown>

beforeEach(() => {
  const base = path.join(root, `case-${++n}`)
  mkdirSync(path.join(base, 'account'), { recursive: true })
  source = path.join(base, 'settings.json')
  target = path.join(base, 'account', 'settings.json')
  record = path.join(base, 'settings-sync.json')
})

describe('syncSettings (T21.02 AC 2)', () => {
  it('T21.02 applies changed default keys, keeps account-only changes', async () => {
    write(source, { model: 'opus', theme: 'dark' })
    expect(await syncSettings(source, target, record)).toBe('synced')
    // Claude saves `/model` in the account's own copy, and the default changes a different key.
    write(target, { ...read(), effort: 'high' })
    write(source, { model: 'sonnet', theme: 'dark' })
    expect(await syncSettings(source, target, record)).toBe('synced')
    expect(read()).toEqual({ model: 'sonnet', theme: 'dark', effort: 'high' })
  })

  it('T21.02 a key the default did not change keeps the account value', async () => {
    write(source, { model: 'opus', theme: 'dark' })
    await syncSettings(source, target, record)
    write(target, { ...read(), model: 'haiku' })
    write(source, { model: 'opus', theme: 'light' })
    await syncSettings(source, target, record)
    expect(read()).toEqual({ model: 'haiku', theme: 'light' })
  })

  it('T21.02 a key the default dropped is dropped, an account-only key stays', async () => {
    write(source, { model: 'opus', theme: 'dark' })
    await syncSettings(source, target, record)
    write(target, { ...read(), own: 1 })
    write(source, { theme: 'dark' })
    await syncSettings(source, target, record)
    expect(read()).toEqual({ theme: 'dark', own: 1 })
  })

  it('T21.02 the first sync keeps keys only the account has', async () => {
    write(source, { model: 'opus' })
    write(target, { hooks: { Stop: [] }, model: 'haiku' })
    await syncSettings(source, target, record)
    expect(read()).toEqual({ hooks: { Stop: [] }, model: 'opus' })
  })

  it('T21.02 keeps the digests, not the values, in the record', async () => {
    write(source, { env: { HTTPS_PROXY: 'http://user:secret@proxy.test' } })
    await syncSettings(source, target, record)
    expect(readFileSync(record, 'utf8')).not.toContain('secret')
  })

  it('T21.02 a trailing comma in the default settings is reported, not guessed at', async () => {
    write(source, '{"model":"opus",}')
    await expect(syncSettings(source, target, record)).rejects.toThrow('cannot be read')
  })

  it('T21.02 an account copy that does not parse is replaced', async () => {
    write(source, { model: 'opus' })
    write(target, '{oops')
    expect(await syncSettings(source, target, record)).toBe('synced')
    expect(read()).toEqual({ model: 'opus' })
  })
})

describe('shared .claude.json keys (T21.02 AC 3)', () => {
  const state = { theme: 'dark', oauthAccount: { emailAddress: 'a@b.test' }, userID: 'u', projects: { '/p': { hasTrustDialogAccepted: true, history: ['x'], mcpServers: { s: {} } } } }

  it('T21.02 takes only deliberate configuration and the trust flags of projects', () => {
    expect(sharedState(state)).toEqual({ theme: 'dark', projects: { '/p': { hasTrustDialogAccepted: true, mcpServers: { s: {} } } } })
  })

  it('T21.02 never takes oauthAccount, and keeps the account own', () => {
    const merged = mergeState({ oauthAccount: { emailAddress: 'own@b.test' }, projects: { '/p': { hasTrustDialogAccepted: true } } }, sharedState(state))
    expect(merged.oauthAccount).toEqual({ emailAddress: 'own@b.test' })
    expect(merged.theme).toBe('dark')
  })

  it('T21.02 an account trust that the default lacks is kept', () => {
    const merged = mergeState({ projects: { '/p': { hasTrustDialogAccepted: true } } }, { projects: { '/p': { hasTrustDialogAccepted: false } } })
    expect(merged.projects).toEqual({ '/p': { hasTrustDialogAccepted: true } })
  })
})
