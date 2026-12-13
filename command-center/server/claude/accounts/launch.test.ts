import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ClaudeAccount, ClaudeSession, Project } from '../../../shared/model.ts'
import { hostEnv } from '../../host/paths.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import { defaultAccount, sessionAccount } from './launch.ts'
import { accountHome } from './homes.ts'

const dataDir = path.join('data dir', 'cc')
const defaultHome = path.resolve('the', 'default home')
const host = hostEnv({ CC_CLAUDE_HOME: defaultHome, PATH: 'p' })
const account = (id: string, signedIn: ClaudeAccount['signedIn'] = 'yes'): ClaudeAccount => ({ id, label: `Label ${id}`, addedAt: 1, signedIn })
const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({ id: 's1', claudeSessionId: 'c1', accountId: 'system', owner: { kind: 'project', projectId: 'p1' }, cwd: '/x', title: 'T', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1, ...over })

async function open(over: { sessions?: ClaudeSession[]; accounts?: ClaudeAccount[]; project?: Partial<Project>; defaultAccountId?: string } = {}) {
  const data = emptyStore()
  data.projects = [{ id: 'p1', name: 'Work', folder: '/x', ...over.project } as Project]
  data.sessions = over.sessions ?? [session()]
  data.settings.claudeAccounts = over.accounts ?? []
  if (over.defaultAccountId) data.settings.defaultAccountId = over.defaultAccountId
  const backend: StoreBackend = { load: async () => data, save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  const logged: string[] = []
  return { store, logged, deps: { store, dataDir, host, log: (m: string) => void logged.push(m) } }
}

describe('sessionAccount (T21.03)', () => {
  it('T21.03 launches on the recorded account even when the project has moved to another (AC 3)', async () => {
    const { store, deps } = await open({ sessions: [session({ accountId: 'acc-work0001' })], accounts: [account('acc-work0001')], project: { accountId: 'system' } })
    const result = sessionAccount(deps, store.get().sessions[0]!)
    expect(result).toMatchObject({ ok: true, accountId: 'acc-work0001', home: accountHome(dataDir, 'acc-work0001') })
    expect(result.ok && result.env({ PATH: 'p' })).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: accountHome(dataDir, 'acc-work0001') })
    expect(store.get().sessions[0]!.accountId).toBe('acc-work0001')
    await store.close()
  })

  it('T21.03 System default has the default home and an unchanged env (AC 8)', async () => {
    const { store, deps } = await open({ accounts: [account('acc-work0001')], project: { accountId: 'acc-work0001' } })
    const result = sessionAccount(deps, store.get().sessions[0]!)
    expect(result).toMatchObject({ ok: true, accountId: 'system', home: defaultHome })
    const base = { PATH: 'p' }
    expect(result.ok && result.env(base)).toBe(base)
    await store.close()
  })

  it('T21.03 a removed account re-resolves from the project, rewrites the record and logs one line naming both ids (AC 4)', async () => {
    const { store, logged, deps } = await open({ sessions: [session({ accountId: 'acc-old00001' })], accounts: [account('acc-work0001')], project: { accountId: 'acc-work0001' } })
    const result = sessionAccount(deps, store.get().sessions[0]!)
    expect(result).toMatchObject({ ok: true, accountId: 'acc-work0001' })
    expect(store.get().sessions[0]!.accountId).toBe('acc-work0001')
    expect(logged).toEqual(['Session s1 was on removed account acc-old00001; now on acc-work0001'])
    await store.close()
  })

  it('T21.03 a removed account of a task session follows the task\'s project, and a general conversation the global default', async () => {
    const task = { id: 't1', projectId: 'p1' }
    const { store, deps } = await open({
      sessions: [session({ id: 'a', accountId: 'acc-old00001', owner: { kind: 'task', taskId: 't1' } }), session({ id: 'b', accountId: 'acc-old00001', owner: { kind: 'general' } as never })],
      accounts: [account('acc-work0001'), account('acc-home0001')],
      project: { accountId: 'acc-work0001' },
      defaultAccountId: 'acc-home0001',
    })
    store.apply((d) => void d.tasks.push(task as never))
    expect(sessionAccount(deps, store.get().sessions[0]!)).toMatchObject({ accountId: 'acc-work0001' })
    expect(sessionAccount(deps, store.get().sessions[1]!)).toMatchObject({ accountId: 'acc-home0001' })
    await store.close()
  })

  it('T21.03 a signed-out account is refused before anything spawns, with its id (AC 5)', async () => {
    const { store, deps } = await open({ sessions: [session({ accountId: 'acc-work0001' })], accounts: [account('acc-work0001', 'no')] })
    const result = sessionAccount(deps, store.get().sessions[0]!)
    expect(result).toEqual({ ok: false, refusal: { ok: false, status: 409, error: "Couldn't start Claude: Label acc-work0001 is signed out", reason: 'Label acc-work0001 is signed out', code: 'account-signed-out', accountId: 'acc-work0001' } })
    await store.close()
  })

  it('T21.03 a removed account whose replacement is signed out is refused too', async () => {
    const { store, deps } = await open({ sessions: [session({ accountId: 'acc-old00001' })], accounts: [account('acc-work0001', 'no')], project: { accountId: 'acc-work0001' } })
    expect(sessionAccount(deps, store.get().sessions[0]!)).toMatchObject({ ok: false, refusal: { code: 'account-signed-out', accountId: 'acc-work0001' } })
    expect(store.get().sessions[0]!.accountId).toBe('acc-work0001')
    await store.close()
  })
})

describe('defaultAccount (T21.03 AC 7)', () => {
  it('T21.03 the lean calls get the global default account home and env', async () => {
    const { store, deps } = await open({ accounts: [account('acc-work0001')], defaultAccountId: 'acc-work0001' })
    expect(defaultAccount(deps, { PATH: 'p' })).toEqual({ env: { PATH: 'p', CLAUDE_CONFIG_DIR: accountHome(dataDir, 'acc-work0001') }, home: accountHome(dataDir, 'acc-work0001') })
    await store.close()
  })

  it('T21.03 with no default the env is the inherited one and the home System default\'s (AC 8)', async () => {
    const { store, deps } = await open({ accounts: [account('acc-work0001')] })
    const base = { PATH: 'p', CLAUDE_CONFIG_DIR: 'C:\\x' }
    const out = defaultAccount(deps, base)
    expect(out.env).toBe(base)
    expect(out.home).toBe(defaultHome)
    await store.close()
  })
})
