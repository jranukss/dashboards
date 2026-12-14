import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import type { HomeEntry } from '../accounts/homes.ts'
import { HOOK_EVENTS, MARKER, REASON, configFile } from './install.ts'
import { hooksHomes, installAccountHooks, installHooks, removeHooks, startHooks } from './start.ts'
import type { HooksContext } from './start.ts'

const root = tempFolder('cc-hooks-homes-')
afterAll(() => removeSandbox(root))

const NOW = new Date(2026, 11, 13, 12).getTime()
const WORK = 'acc-work0001'
const OLD = 'acc-old00001'
const OTHER_KEYS = { model: 'opus', permissions: { allow: ['Bash(ls)'] }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }] } }

const stores: Store[] = []
afterEach(async () => {
  await Promise.all(stores.splice(0).map((s) => s.close()))
})

let count = 0
/** A System default home and two account homes, each with a settings file of its own, a data folder, and a store that lists the accounts. */
async function rig(options: { made?: string[]; meta?: object } = {}) {
  const dir = path.join(root, `case-${++count}`)
  const homes: HomeEntry[] = [
    { accountId: 'system', home: path.join(dir, 'system home') },
    { accountId: WORK, home: path.join(dir, 'data', 'claude-accounts', WORK, 'home') },
    { accountId: OLD, home: path.join(dir, 'data', 'claude-accounts', OLD, 'home') },
  ]
  for (const { accountId, home } of homes) {
    if (!(options.made ?? ['system', WORK, OLD]).includes(accountId)) continue
    mkdirSync(home, { recursive: true })
    writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ ...OTHER_KEYS, label: accountId }, null, 2) + '\n')
  }
  const store = await openStore({ load: async () => ({ ...emptyStore(), meta: { ...options.meta } }), save: async () => undefined, watch: () => () => undefined })
  stores.push(store)
  const log = vi.fn()
  const ctx: HooksContext = { store, port: 5290, dataDir: path.join(dir, 'data'), claudeHome: homes[0]!.home, node: 'C:\\node\\node.exe', now: NOW, homes: () => homes, log }
  const file = (id: string) => path.join(homes.find((h) => h.accountId === id)!.home, 'settings.json')
  const json = (id: string) => JSON.parse(readFileSync(file(id), 'utf8')) as { hooks?: Record<string, { hooks: { command: string }[] }[]> } & Record<string, unknown>
  const ours = (id: string) => HOOK_EVENTS.map((event) => (json(id).hooks?.[event] ?? []).filter((e) => e.hooks.some((h) => h.command.includes(MARKER))).length)
  return { ctx, store, homes, file, json, ours, log }
}

describe('hooks in every home (T21.04)', () => {
  it('AC 1: a start puts our entry in System default and in both account homes, and lists three homes installed', async () => {
    const t = await rig()
    await startHooks(t.ctx)
    for (const id of ['system', WORK, OLD]) expect(t.ours(id), id).toEqual([1, 1, 1, 1])
    expect(hooksHomes(t.ctx).map((h) => [h.accountId, h.state])).toEqual([['system', 'installed'], [WORK, 'installed'], [OLD, 'installed']])
    expect(hooksHomes(t.ctx).map((h) => h.home)).toEqual(t.homes.map((h) => h.home))
    expect(t.store.get().meta.hooks).toMatchObject({ state: 'installed', path: t.file('system') })
    expect(t.store.get().meta.accountHooks?.[WORK]).toMatchObject({ state: 'installed', path: t.file(WORK) })
  })

  it('AC 1: System default alone behaves as before, with no account records', async () => {
    const t = await rig()
    await startHooks({ ...t.ctx, homes: undefined })
    expect(t.ours('system')).toEqual([1, 1, 1, 1])
    expect(t.ours(WORK)).toEqual([0, 0, 0, 0])
    expect(t.store.get().meta.accountHooks).toBeUndefined()
    expect(hooksHomes({ ...t.ctx, homes: undefined })).toEqual([{ accountId: 'system', home: t.homes[0]!.home, state: 'installed' }])
  })

  it('AC 6: installs, repairs and removes in every home, and removing changes nothing else in those files', async () => {
    const t = await rig()
    expect((await installHooks(t.ctx)).state).toBe('installed')
    for (const id of ['system', WORK, OLD]) expect(t.ours(id), id).toEqual([1, 1, 1, 1])

    // Repair: an entry that Juan edited by hand in one account home is brought back, and the others stay as they are.
    const work = t.json(WORK)
    work.hooks!.Stop = []
    writeFileSync(t.file(WORK), JSON.stringify(work))
    expect(t.ours(WORK)).toEqual([1, 0, 1, 1])
    expect((await installHooks(t.ctx)).state).toBe('installed')
    for (const id of ['system', WORK, OLD]) expect(t.ours(id), id).toEqual([1, 1, 1, 1])

    expect((await removeHooks(t.ctx)).state).toBe('removed')
    for (const id of ['system', WORK, OLD]) expect(t.ours(id), id).toEqual([0, 0, 0, 0])
    for (const id of ['system', WORK, OLD]) expect(t.json(id), id).toEqual({ ...OTHER_KEYS, label: id })
    expect(hooksHomes(t.ctx).map((h) => h.state)).toEqual(['removed', 'removed', 'removed'])
    expect(existsSync(configFile(t.ctx.dataDir))).toBe(false)
  })

  it('a home whose settings are malformed fails alone: the others are installed, and the secret stays while one still has our entry', async () => {
    const t = await rig()
    await installHooks(t.ctx)
    writeFileSync(t.file(WORK), '{ not json')
    const removed = await removeHooks(t.ctx)
    expect(removed).toMatchObject({ state: 'failed', reason: REASON.invalid })
    expect(t.ours('system')).toEqual([0, 0, 0, 0])
    expect(t.ours(OLD)).toEqual([0, 0, 0, 0])
    expect(readFileSync(t.file(WORK), 'utf8')).toBe('{ not json')
    expect(hooksHomes(t.ctx).map((h) => h.state)).toEqual(['removed', 'installed', 'removed'])
    expect(existsSync(configFile(t.ctx.dataDir))).toBe(true)
    expect(t.log).toHaveBeenCalledWith(expect.stringContaining(`for account ${WORK}`))
  })

  it('CR21.01-02: an account home that is not made yet is not an error and is retried on the next start', async () => {
    const t = await rig({ made: ['system', WORK] })
    await startHooks(t.ctx)
    expect(hooksHomes(t.ctx).map((h) => [h.accountId, h.state, h.reason])).toEqual([['system', 'installed', undefined], [WORK, 'installed', undefined], [OLD, 'failed', REASON.noHome]])
    expect(existsSync(t.homes[2]!.home)).toBe(false)
    expect(t.log).not.toHaveBeenCalled()
    mkdirSync(t.homes[2]!.home, { recursive: true })
    await startHooks(t.ctx)
    expect(hooksHomes(t.ctx)[2]).toMatchObject({ accountId: OLD, state: 'installed' })
    expect(t.ours(OLD)).toEqual([1, 1, 1, 1])
  })

  it('after Remove hooks a start installs nothing, in any home, and a newly added account is left alone (Q-044)', async () => {
    const t = await rig()
    await installHooks(t.ctx)
    await removeHooks(t.ctx)
    t.store.apply((d) => void delete d.meta.accountHooks)
    await startHooks(t.ctx)
    for (const id of ['system', WORK, OLD]) expect(t.ours(id), id).toEqual([0, 0, 0, 0])
    expect(await installAccountHooks(t.ctx, WORK)).toBeUndefined()
  })

  it('adding an account installs in its home alone, when hooks are wanted', async () => {
    const t = await rig()
    await installHooks({ ...t.ctx, homes: () => t.homes.slice(0, 2) })
    expect(t.ours(OLD)).toEqual([0, 0, 0, 0])
    expect(await installAccountHooks(t.ctx, OLD)).toMatchObject({ state: 'installed', path: t.file(OLD) })
    expect(t.ours(OLD)).toEqual([1, 1, 1, 1])
    expect(await installAccountHooks(t.ctx, 'acc-unknown01')).toBeUndefined()
  })

  it('a start brings the commands of installed account homes up to date in the app, and leaves removed ones removed', async () => {
    const t = await rig()
    await startHooks({ ...t.ctx, app: false, node: 'C:/Old/node.exe' })
    const old = readFileSync(t.file(WORK), 'utf8')
    await startHooks({ ...t.ctx, app: true, node: 'C:/New/Command Center.exe' })
    const updated = readFileSync(t.file(WORK), 'utf8')
    expect(updated).not.toBe(old)
    expect(updated).toContain('Command Center.exe')
    expect(updated).toContain('ELECTRON_RUN_AS_NODE=1')
    expect(t.json(WORK).model).toBe('opus')
  })
})
