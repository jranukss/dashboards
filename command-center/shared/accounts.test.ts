import { afterAll, describe, expect, it } from 'vitest'
import { migrate } from '../server/store/migrate.ts'
import { removeSandbox, tempFolder } from '../tests/fixtures/sandbox.ts'
import { loadFixtureStore } from '../tests/fixtures/stores.ts'
import { SYSTEM_ACCOUNT, accountLabel, isKnownAccount, resolveAccount } from './accounts.ts'
import type { Store } from './model.ts'

const sandbox = tempFolder('cc-accounts-')
afterAll(() => removeSandbox(sandbox))

/** The `accounts` fixture store: Work (signed in) and Old (signed out); p-work on Work, p-home unset, p-gone on a removed account. */
const fixture = (): Store => migrate(loadFixtureStore('accounts', sandbox))
const projectOf = (store: Store, id: string) => store.projects.find((p) => p.id === id)!

describe('resolveAccount (T21.01)', () => {
  it('resolves project, default, system in order', () => {
    const store = fixture()
    expect(resolveAccount({ project: projectOf(store, 'p-work'), settings: store.settings })).toEqual({ accountId: 'acc-work0001', source: 'project', usable: true })
    expect(resolveAccount({ project: projectOf(store, 'p-home'), settings: store.settings })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'system', usable: true })
    const withDefault = { ...store.settings, defaultAccountId: 'acc-work0001' }
    expect(resolveAccount({ project: projectOf(store, 'p-home'), settings: withDefault })).toEqual({ accountId: 'acc-work0001', source: 'default', usable: true })
    // The project's own choice beats the default, System default included.
    expect(resolveAccount({ project: { accountId: SYSTEM_ACCOUNT }, settings: withDefault })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'project', usable: true })
  })

  it('a general conversation, with no project, follows the global default', () => {
    const { settings } = fixture()
    expect(resolveAccount({ settings })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'system', usable: true })
    expect(resolveAccount({ settings: { ...settings, defaultAccountId: 'acc-work0001' } })).toEqual({ accountId: 'acc-work0001', source: 'default', usable: true })
  })

  it('a removed project account falls through as if it were unset', () => {
    const store = fixture()
    const gone = projectOf(store, 'p-gone')
    expect(gone.accountId).toBe('acc-removed1')
    expect(resolveAccount({ project: gone, settings: store.settings })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'system', usable: true })
    expect(resolveAccount({ project: gone, settings: { ...store.settings, defaultAccountId: 'acc-work0001' } })).toMatchObject({ accountId: 'acc-work0001', source: 'default' })
  })

  it('a removed default falls through to System default (negative)', () => {
    const { settings } = fixture()
    expect(resolveAccount({ settings: { ...settings, defaultAccountId: 'acc-removed1' } })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'system', usable: true })
  })

  it('a signed-out account is returned unusable, not skipped', () => {
    const { settings } = fixture()
    expect(resolveAccount({ project: { accountId: 'acc-old00001' }, settings })).toEqual({ accountId: 'acc-old00001', source: 'project', usable: false, reason: 'signed-out' })
    expect(resolveAccount({ settings: { ...settings, defaultAccountId: 'acc-old00001' } })).toEqual({ accountId: 'acc-old00001', source: 'default', usable: false, reason: 'signed-out' })
  })

  it('an account whose sign-in state is unknown is usable', () => {
    const { settings } = fixture()
    const unknown = { ...settings, claudeAccounts: settings.claudeAccounts!.map((a) => ({ ...a, signedIn: 'unknown' as const })) }
    expect(resolveAccount({ project: { accountId: 'acc-old00001' }, settings: unknown })).toMatchObject({ accountId: 'acc-old00001', usable: true })
  })

  it('a store with no accounts at all resolves to System default', () => {
    expect(resolveAccount({ project: { accountId: 'acc-work0001' }, settings: {} })).toEqual({ accountId: SYSTEM_ACCOUNT, source: 'system', usable: true })
  })
})

describe('accountLabel and isKnownAccount', () => {
  it('names System default, an account by its label, and a removed one without its id', () => {
    const { settings } = fixture()
    expect(accountLabel(SYSTEM_ACCOUNT, settings)).toBe('System default')
    expect(accountLabel('acc-work0001', settings)).toBe('Work')
    expect(accountLabel('acc-removed1', settings)).toBe('Removed account')
  })

  it('knows System default and the added accounts only', () => {
    const { settings } = fixture()
    expect([SYSTEM_ACCOUNT, 'acc-work0001', 'acc-old00001', 'acc-removed1', ''].map((id) => isKnownAccount(id, settings))).toEqual([true, true, true, false, false])
  })
})
