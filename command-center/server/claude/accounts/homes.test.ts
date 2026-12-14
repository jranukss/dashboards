import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../../host/paths.ts'
import { ACCOUNTS_DIR, accountHome, claudeHomeEntries, claudeHomes, isAccountId } from './homes.ts'

const root = tempFolder('cc homes ')
afterAll(() => removeSandbox(root))

const dataDir = path.join(root, 'data')
const defaultHome = path.join(root, 'default home')
const host = hostEnv({ CC_CLAUDE_HOME: defaultHome, USERPROFILE: root, HOME: root })
const account = (id: string) => ({ id, label: id, addedAt: 1, signedIn: 'yes' as const })

describe('accountHome (T21.01 AC 9)', () => {
  it('is <dataDir>/claude-accounts/<id>/home', () => {
    expect(accountHome(dataDir, 'acc-work0001')).toBe(path.join(dataDir, ACCOUNTS_DIR, 'acc-work0001', 'home'))
  })

  it('refuses ids that are not plain', () => {
    for (const id of ['..\\x', 'a/b', '', '..', 'acc-work0001/..', 'ACC-WORK0001', 'short', 'a'.repeat(41), 'acc work 0001', 'acc-work000\u0000', 'system'])
      expect(() => accountHome(dataDir, id), JSON.stringify(id)).toThrow('Invalid Claude account id')
  })

  it('takes ids of 8 to 40 lowercase letters, digits and dashes', () => {
    expect([isAccountId('abcd-123'), isAccountId('a'.repeat(40)), isAccountId('abcd123'), isAccountId(undefined), isAccountId(12345678)]).toEqual([true, true, false, false, false])
  })
})

describe('claudeHomes (T21.01 AC 10)', () => {
  it('lists System default first, then each account home, none twice', () => {
    const homes = claudeHomes(host, dataDir, { claudeAccounts: [account('acc-work0001'), account('acc-old00001'), account('acc-work0001')] })
    expect(homes).toEqual([defaultHome, accountHome(dataDir, 'acc-work0001'), accountHome(dataDir, 'acc-old00001')])
  })

  it('lists System default alone when there are no accounts', () => {
    expect(claudeHomes(host, dataDir, {})).toEqual([defaultHome])
  })

  it('lists each home once by real path, even when two paths reach the same folder', () => {
    const real = accountHome(dataDir, 'acc-work0001')
    mkdirSync(real, { recursive: true })
    // System default's home is a link to Work's folder, and account Link's home is that same link.
    const linked = accountHome(dataDir, 'acc-link0001')
    mkdirSync(path.dirname(linked), { recursive: true })
    symlinkSync(real, linked, 'junction')
    const viaLink = hostEnv({ CC_CLAUDE_HOME: linked, USERPROFILE: root, HOME: root })
    expect(claudeHomes(viaLink, dataDir, { claudeAccounts: [account('acc-work0001'), account('acc-link0001')] })).toEqual([linked])
  })

  it('treats a folder that is not made yet as itself, and skips an id that is not plain (negative)', () => {
    const homes = claudeHomes(host, dataDir, { claudeAccounts: [account('acc-missing01'), account('..\\x')] })
    expect(homes).toEqual([defaultHome, accountHome(dataDir, 'acc-missing01')])
  })
})

describe('claudeHomeEntries (T21.04)', () => {
  it('names whose each home is: system for System default, the id for an account', () => {
    expect(claudeHomeEntries(host, dataDir, { claudeAccounts: [account('acc-work0001'), account('acc-old00001')] })).toEqual([
      { accountId: 'system', home: defaultHome },
      { accountId: 'acc-work0001', home: accountHome(dataDir, 'acc-work0001') },
      { accountId: 'acc-old00001', home: accountHome(dataDir, 'acc-old00001') },
    ])
  })

  it('CR21.01-02: lists an account whose folder is not made yet, so each reader has to skip a home that is not there', () => {
    const entries = claudeHomeEntries(host, dataDir, { claudeAccounts: [account('acc-notmade01')] })
    expect(entries.map((e) => e.accountId)).toEqual(['system', 'acc-notmade01'])
    expect(existsSync(entries[1]!.home)).toBe(false)
  })
})
