import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ClaudeAccount } from '../../../shared/model.ts'
import { hostEnv } from '../../host/paths.ts'
import { STUB_CLAUDE, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import { checkIfStale, checkSignedIn, readLogin, sameLogin, stateFile, STALE_AFTER_MS } from './identity.ts'
import { accountHome } from './homes.ts'

let root = ''
const ID = 'acc-work0001'

beforeEach(() => {
  root = tempFolder('cc-identity-')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

async function open(account: Partial<ClaudeAccount> = {}) {
  const data = emptyStore()
  data.settings.claudeAccounts = [{ id: ID, label: 'Work', addedAt: 1, signedIn: 'yes', ...account }]
  const backend: StoreBackend = { load: async () => data, save: async () => {}, watch: () => () => {} }
  return openStore(backend)
}
const signedInHome = (email = 'a@example.test') => {
  const home = accountHome(root, ID)
  mkdirSync(home, { recursive: true })
  writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: email, organizationUuid: 'org-1', organizationName: 'Org' } }))
}
const deps = (store: Awaited<ReturnType<typeof open>>, env: Record<string, string> = {}, extra = {}) => ({ store, dataDir: root, host: hostEnv({ ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: root, ...env }), ...extra })

describe('readLogin and sameLogin (T21.05)', () => {
  it('T21.05 reads the email and the organisation from oauthAccount and nothing else', async () => {
    signedInHome(' Work.Person@Example.test ')
    expect(await readLogin(path.join(accountHome(root, ID), '.claude.json'))).toEqual({ email: 'Work.Person@Example.test', orgId: 'org-1', orgName: 'Org' })
  })

  it('T21.05 a missing, broken or email-less file is no login, and a BOM does not matter', async () => {
    const file = path.join(root, 'state.json')
    expect(await readLogin(file)).toBeUndefined()
    writeFileSync(file, '{ not json')
    expect(await readLogin(file)).toBeUndefined()
    writeFileSync(file, JSON.stringify({ oauthAccount: { organizationUuid: 'x' } }))
    expect(await readLogin(file)).toBeUndefined()
    writeFileSync(file, '\uFEFF' + JSON.stringify({ oauthAccount: { emailAddress: 'a@example.test' } }))
    expect(await readLogin(file)).toEqual({ email: 'a@example.test' })
  })

  it('T21.05 the same email needs the same organisation unless one side has none (Orca)', () => {
    expect(sameLogin({ email: 'A@x.test', orgId: 'o1' }, { email: 'a@x.test', orgId: 'o1' })).toBe(true)
    expect(sameLogin({ email: 'a@x.test', orgId: 'o1' }, { email: 'a@x.test', orgId: 'o2' })).toBe(false)
    expect(sameLogin({ email: 'a@x.test' }, { email: 'a@x.test', orgId: 'o2' })).toBe(true)
    expect(sameLogin({ email: 'a@x.test' }, { email: 'b@x.test' })).toBe(false)
  })

  it('T21.05 System default keeps its login in ~/.claude.json unless a variable chose its folder', () => {
    const host = hostEnv({ HOME: '/h', USERPROFILE: 'C:\\h' }, 'linux')
    expect(stateFile(host, '/h/.claude', undefined)).toBe('/h/.claude.json')
    expect(stateFile(host, '/other', 'CLAUDE_CONFIG_DIR')).toBe('/other/.claude.json')
  })
})

describe('checkSignedIn (T21.05 AC 7)', () => {
  it('T21.05 signed in, signed out, can\'t tell', async () => {
    const store = await open({ signedIn: 'unknown' })
    signedInHome()
    expect(await checkSignedIn(deps(store), ID)).toBe('yes')
    expect(store.get().settings.claudeAccounts![0]).toMatchObject({ signedIn: 'yes', checkedAt: expect.any(Number) })

    rmSync(path.join(accountHome(root, ID), '.claude.json'))
    expect(await checkSignedIn(deps(store), ID)).toBe('no')
    expect(store.get().settings.claudeAccounts![0]!.signedIn).toBe('no')

    signedInHome()
    expect(await checkSignedIn(deps(store, { CC_STUB_AUTH_STATUS: 'hang' }, { timeoutMs: 300 }), ID)).toBe('unknown')
    expect(store.get().settings.claudeAccounts![0]!.signedIn).toBe('unknown')
    await store.close()
  })

  it('T21.05 a CLI without `auth status` is read from oauthAccount: present is yes, lost is no', async () => {
    const store = await open()
    signedInHome()
    expect(await checkSignedIn(deps(store, { CC_STUB_AUTH_STATUS: 'none' }), ID)).toBe('yes')
    rmSync(path.join(accountHome(root, ID), '.claude.json'))
    expect(await checkSignedIn(deps(store, { CC_STUB_AUTH_STATUS: 'none' }), ID)).toBe('no')
    await store.close()
  })

  it('T21.05 no CLI at all is unknown, not signed out', async () => {
    const store = await open()
    expect(await checkSignedIn(deps(store, { CC_CLAUDE_BIN: path.join(root, 'nope.mjs') }), ID)).toBe('unknown')
    await store.close()
  })

  it('T21.05 System default and a removed account have nothing to check', async () => {
    const store = await open()
    expect(await checkSignedIn(deps(store), 'system')).toBeUndefined()
    expect(await checkSignedIn(deps(store), 'acc-gone0001')).toBeUndefined()
    await store.close()
  })

  it('T21.05 a check before a launch runs only for an account never checked or checked over an hour ago', async () => {
    const store = await open({ signedIn: 'yes' })
    // No .claude.json: a check would turn the account to `no`.
    await checkIfStale(deps(store, {}, { now: () => 1000 }), ID)
    expect(store.get().settings.claudeAccounts![0]!.signedIn).toBe('no')
    store.apply((d) => void (d.settings.claudeAccounts![0]!.signedIn = 'yes'))
    await checkIfStale(deps(store, {}, { now: () => 1000 + STALE_AFTER_MS }), ID)
    expect(store.get().settings.claudeAccounts![0]!.signedIn).toBe('yes')
    await checkIfStale(deps(store, {}, { now: () => 1001 + STALE_AFTER_MS }), ID)
    expect(store.get().settings.claudeAccounts![0]!.signedIn).toBe('no')
    await store.close()
  })
})
