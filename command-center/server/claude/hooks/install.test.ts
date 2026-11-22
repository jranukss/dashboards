import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import type { HooksRecord } from '../../../shared/model.ts'
import { FIXTURES_DIR, removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { claudeHome, hostEnv } from '../../host/paths.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { HOOK_EVENTS, MARKER, REASON, configFile, hookCommand, install, remove, scriptFile, settingsFile } from './install.ts'
import { installHooks, removeHooks, startHooks } from './start.ts'

const root = tempFolder('cc-hooks-install-')
afterAll(() => removeSandbox(root))
afterEach(() => vi.restoreAllMocks())

const NOW = new Date(2026, 10, 8, 12).getTime()
const NODE = 'C:\\Program Files\\nodejs\\node.exe'
const fixture = (name: string) => readFileSync(path.join(FIXTURES_DIR, 'settings-json', `${name}.json`), 'utf8')

let count = 0
/** A temp Claude home (found through CC_CLAUDE_HOME, as the server finds it) holding `settings`, and a temp data folder. Never the real ones (R-Q-3). */
function setup(settings?: string) {
  const dir = path.join(root, `case-${++count}`)
  const homeDir = path.join(dir, 'claude home')
  mkdirSync(homeDir, { recursive: true })
  const home = claudeHome(hostEnv({ ...process.env, CC_CLAUDE_HOME: homeDir }, process.platform)).path
  expect(home.startsWith(root)).toBe(true)
  const dataDir = path.join(dir, 'data')
  if (settings !== undefined) writeFileSync(path.join(home, 'settings.json'), settings)
  const place = { claudeHome: home, dataDir, node: NODE, now: NOW }
  const file = settingsFile(home)
  return {
    home,
    dataDir,
    file,
    place,
    run: (previous?: HooksRecord) => install({ ...place, port: 5280, previous }),
    drop: (previous?: HooksRecord) => remove({ ...place, previous }),
    text: () => readFileSync(file, 'utf8'),
    json: () => JSON.parse(readFileSync(file, 'utf8')),
    backups: () => (existsSync(path.join(dataDir, 'backups')) ? readdirSync(path.join(dataDir, 'backups')) : []),
  }
}

type Settings = { hooks?: Record<string, { matcher: string; hooks: { type: string; command: string; timeout?: number }[] }[]> } & Record<string, unknown>
const ours = (list: Settings['hooks'] = {}, event: string) => (list[event] ?? []).filter((e) => e.hooks.some((h) => h.command.includes(MARKER)))

const USER_FIXTURES = ['valid-with-user-hooks', 'with-pixel-agents-and-rtk', 'none']

describe.each(USER_FIXTURES)('install on %s', (name) => {
  it('T12.03 keeps every existing key and hook, adds ours after them, and backs up the original (AC 1)', async () => {
    const original = fixture(name)
    const t = setup(original)
    const record = await t.run()
    expect(record).toMatchObject({ state: 'installed', path: t.file })
    const before = JSON.parse(original) as Settings
    const after = t.json() as Settings
    expect(Object.keys(after).filter((k) => k !== 'hooks')).toEqual(Object.keys(before).filter((k) => k !== 'hooks'))
    for (const key of Object.keys(before).filter((k) => k !== 'hooks')) expect(after[key]).toEqual(before[key])
    for (const [event, list] of Object.entries(before.hooks ?? {})) expect(after.hooks?.[event]?.slice(0, list.length)).toEqual(list)
    for (const event of HOOK_EVENTS) {
      expect(ours(after.hooks, event), event).toEqual([{ matcher: '', hooks: [{ type: 'command', command: hookCommand(NODE, scriptFile(t.dataDir)), timeout: 10 }] }])
      expect(after.hooks?.[event]?.at(-1)).toEqual(ours(after.hooks, event)[0])
    }
    expect(t.backups()).toEqual(['claude-settings-2026-11-08.json'])
    expect(readFileSync(path.join(t.dataDir, 'backups', t.backups()[0]), 'utf8')).toBe(original)
  })

  it('T12.03 removes only its own entries and leaves everything else as it was (AC 5)', async () => {
    const original = fixture(name)
    const t = setup(original)
    const installed = await t.run()
    const removed = await t.drop(installed)
    expect(removed).toMatchObject({ state: 'removed' })
    expect(t.json()).toEqual(JSON.parse(original))
    expect(t.text()).not.toContain(MARKER)
    expect(existsSync(configFile(t.dataDir))).toBe(false)
  })

  it('T12.03 installing twice leaves our entries once and no second backup (AC 4)', async () => {
    const t = setup(fixture(name))
    const first = await t.run()
    const written = t.text()
    expect(await t.run(first)).toMatchObject({ state: 'installed' })
    expect(t.text()).toBe(written)
    for (const event of HOOK_EVENTS) expect(ours(t.json().hooks, event)).toHaveLength(1)
    expect(t.backups()).toHaveLength(1)
  })
})

describe('install', () => {
  it('T12.03 creates the file with only our hooks when there is none, and has nothing to back up (AC 2)', async () => {
    const t = setup()
    expect(await t.run()).toMatchObject({ state: 'installed', created: { hooks: true } })
    const after = t.json() as Settings
    expect(Object.keys(after)).toEqual(['hooks'])
    expect(Object.keys(after.hooks!)).toEqual([...HOOK_EVENTS])
    expect(t.backups()).toEqual([])
    expect(t.text()).toBe(JSON.stringify(after, null, 2) + '\n')
  })

  it('T12.03 writes nothing when the file is not valid JSON, and records why (AC 3)', async () => {
    const t = setup(fixture('invalid'))
    const before = readFileSync(t.file)
    expect(await t.run()).toEqual({ state: 'failed', at: NOW, reason: REASON.invalid })
    expect(readFileSync(t.file).equals(before)).toBe(true)
    expect(t.backups()).toEqual([])
    expect(existsSync(path.join(t.dataDir, 'hooks'))).toBe(false)
    expect(readdirSync(t.home)).toEqual(['settings.json'])
  })

  it('T12.03 refuses an empty file as not valid and leaves it alone', async () => {
    const t = setup('')
    expect(await t.run()).toMatchObject({ state: 'failed', reason: REASON.invalid })
    expect(t.text()).toBe('')
  })

  it.each(['wrong-shape-list', 'wrong-shape-hooks-string', 'wrong-shape-event-string'])(
    'T12.05 valid JSON of the wrong shape gives the shape reason and writes nothing: %s',
    async (name) => {
      for (const act of ['run', 'drop'] as const) {
        const t = setup(fixture(name))
        const before = createHash('sha256').update(readFileSync(t.file)).digest('hex')
        const record = await t[act]()
        expect(record).toEqual({ state: 'failed', at: NOW, reason: REASON.shape })
        expect(REASON.shape).toBe("settings file isn't in the format Claude Code uses")
        expect(createHash('sha256').update(readFileSync(t.file)).digest('hex')).toBe(before)
        expect(t.backups()).toEqual([])
        expect(existsSync(path.join(t.dataDir, 'hooks'))).toBe(false)
      }
    },
  )

  it('T12.03 writes nothing when the settings file cannot be read as a file (not writable)', async () => {
    const t = setup()
    mkdirSync(t.file)
    expect(await t.run()).toMatchObject({ state: 'failed', reason: REASON.unwritable })
    expect(readdirSync(t.home)).toEqual(['settings.json'])
    expect(existsSync(path.join(t.dataDir, 'hooks'))).toBe(false)
  })

  it('T12.03 says the Claude home was not found when neither it nor the file exist', async () => {
    const t = setup()
    rmSync(t.home, { recursive: true })
    expect(await t.run()).toMatchObject({ state: 'failed', reason: REASON.noHome })
    expect(existsSync(t.home)).toBe(false)
    expect(existsSync(t.dataDir)).toBe(false)
  })

  it('T12.03 abandons the write when the file changes while it works, and leaves the other writer\'s file (negative)', async () => {
    const t = setup(fixture('valid-with-user-hooks'))
    const real = fs.mkdir
    vi.spyOn(fs, 'mkdir').mockImplementation(async (...args: Parameters<typeof fs.mkdir>) => {
      const made = await real(...args)
      if (String(args[0]).endsWith('backups')) {
        writeFileSync(t.file, '{"someone": "else"}')
        utimesSync(t.file, new Date(NOW), new Date(NOW))
      }
      return made
    })
    expect(await t.run()).toMatchObject({ state: 'failed', reason: REASON.changed })
    expect(t.text()).toBe('{"someone": "else"}')
    expect(readdirSync(t.home)).toEqual(['settings.json'])
  })

  it('T12.03 refuses a node or script path it cannot quote and writes nothing', async () => {
    const t = setup(fixture('none'))
    const before = t.text()
    expect(await install({ ...t.place, node: 'C:\\a"b\\node.exe', port: 5280 })).toMatchObject({ state: 'failed', reason: REASON.unwritable })
    expect(t.text()).toBe(before)
    expect(existsSync(t.dataDir)).toBe(false)
  })

  it('T12.03 replaces entries with the marker in place, never beside them (AC 4)', async () => {
    const t = setup(fixture('with-cc-hooks'))
    expect(await t.run()).toMatchObject({ state: 'installed' })
    const after = t.json() as Settings
    for (const event of HOOK_EVENTS) expect(ours(after.hooks, event), event).toHaveLength(1)
    expect(after.hooks!.Stop.map((e) => e.hooks[0].command.includes(MARKER))).toEqual([false, true])
    expect(after.hooks!.Stop[0].hooks[0].command).toContain('chime.ps1')
    expect(after.hooks!.SessionStart[0].hooks[0].command).toBe(hookCommand(NODE, scriptFile(t.dataDir)))
  })

  it('T12.03 keeps the indent, the line ends, a tab, a final newline and a byte order mark of the file', async () => {
    const body = (indent: string) => JSON.stringify({ model: 'opus', permissions: { allow: ['Read'] } }, null, indent)
    for (const [text, indent] of [
      [body('    ') + '\n', '    '],
      [body('\t'), '\t'],
      ['\uFEFF' + body('  ').replaceAll('\n', '\r\n') + '\r\n', '  '],
    ] as const) {
      const t = setup(text)
      await t.run()
      const written = t.text()
      const bom = text.startsWith('\uFEFF') ? '\uFEFF' : ''
      const eol = text.includes('\r\n') ? '\r\n' : '\n'
      expect(written.startsWith(bom + '{' + eol + indent + '"model"')).toBe(true)
      expect(written.endsWith(text.endsWith('\n') ? eol : '}')).toBe(true)
      expect(JSON.parse(written.slice(bom.length)).model).toBe('opus')
    }
  })

  it('T12.03 writes the script and a config with the port and a 32-byte token that survives a reinstall', async () => {
    const t = setup(fixture('none'))
    const first = await t.run()
    const config = JSON.parse(readFileSync(configFile(t.dataDir), 'utf8')) as { port: number; token: string }
    expect(config.port).toBe(5280)
    expect(config.token).toMatch(/^[0-9a-f]{64}$/)
    expect(readFileSync(scriptFile(t.dataDir), 'utf8')).toContain('process.exit(0)')
    await install({ ...t.place, port: 5281, previous: first })
    expect(JSON.parse(readFileSync(configFile(t.dataDir), 'utf8'))).toEqual({ port: 5281, token: config.token })
  })

  it('T12.03 never leaves a temp file next to settings.json', async () => {
    const t = setup(fixture('none'))
    await t.run()
    expect(readdirSync(t.home)).toEqual(['settings.json'])
  })
})

describe('remove', () => {
  it('T12.03 removes containers only when Command Center created them (AC 5)', async () => {
    const original = '{\n  "hooks": {\n    "Stop": [],\n    "PreToolUse": []\n  }\n}\n'
    const t = setup(original)
    const installed = await t.run()
    expect(installed.created).toEqual({ hooks: false, events: ['SessionStart', 'Notification', 'UserPromptSubmit'] })
    await t.drop(installed)
    expect(t.json()).toEqual({ hooks: { Stop: [], PreToolUse: [] } })
  })

  it('T12.03 leaves empty containers alone when it has no record of making them', async () => {
    const t = setup(fixture('with-cc-hooks'))
    expect(await t.drop()).toMatchObject({ state: 'removed' })
    const after = t.json() as Settings
    expect(after.hooks!.SessionStart).toEqual([])
    expect(after.hooks!.Stop).toHaveLength(1)
    expect(t.text()).not.toContain(MARKER)
  })

  it('T12.03 takes only our hook out of an entry that also holds someone else\'s', async () => {
    const mixed = { hooks: { Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'echo hi' }, { type: 'command', command: `node x.mjs ${MARKER}` }] }] } }
    const t = setup(JSON.stringify(mixed, null, 2))
    await t.drop()
    expect(t.json()).toEqual({ hooks: { Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'echo hi' }] }] } })
  })

  it('T12.03 changes nothing and says why when the file is not valid JSON (negative)', async () => {
    const t = setup(fixture('invalid'))
    const before = readFileSync(t.file)
    expect(await t.drop()).toMatchObject({ state: 'failed', reason: REASON.invalid })
    expect(readFileSync(t.file).equals(before)).toBe(true)
  })

  it('T12.03 with no settings file there is nothing to take out, and the secret still goes', async () => {
    const t = setup()
    const installed = await t.run()
    rmSync(t.file)
    expect(await t.drop(installed)).toMatchObject({ state: 'removed' })
    expect(existsSync(t.file)).toBe(false)
    expect(existsSync(configFile(t.dataDir))).toBe(false)
  })
})

describe('under the app (T14.06)', () => {
  const EXE = 'C:/Program Files/Command Center/Command Center.exe'
  const commands = (t: ReturnType<typeof setup>, event: string) => ours(t.json().hooks, event).flatMap((e) => e.hooks.map((h) => h.command))

  it('T14.06 app mode writes the ELECTRON_RUN_AS_NODE command with escaped paths (AC 1)', async () => {
    const t = setup(fixture('valid-with-user-hooks'))
    const place = { ...t.place, node: EXE, app: true, dataDir: path.join(t.dataDir, "it's $HOME") }
    expect(await install({ ...place, port: 5280 })).toMatchObject({ state: 'installed' })
    const expected = `ELECTRON_RUN_AS_NODE=1 "${EXE}" ${hookCommand(EXE, scriptFile(place.dataDir)).slice(`"${EXE}" `.length)}`
    expect(expected).toContain(String.fromCharCode(92) + '$HOME')
    for (const event of HOOK_EVENTS) expect(commands(t, event), event).toEqual([expected])
    expect(hookCommand(EXE, scriptFile(place.dataDir), true)).toBe(expected)
  })

  it('T14.06 outside the app the command keeps v1 form', async () => {
    const t = setup(fixture('none'))
    await t.run()
    for (const event of HOOK_EVENTS) expect(commands(t, event)).toEqual([hookCommand(NODE, scriptFile(t.dataDir))])
    expect(commands(t, 'Stop')[0]).not.toContain('ELECTRON_RUN_AS_NODE')
  })

  describe('on start', () => {
    const stores: Store[] = []
    afterEach(async () => {
      await Promise.all(stores.splice(0).map((s) => s.close()))
    })
    const open = async (hooks?: HooksRecord) => {
      const store = await openStore({ load: async () => ({ ...emptyStore(), meta: hooks ? { hooks } : {} }), save: async () => undefined, watch: () => () => undefined })
      stores.push(store)
      return store
    }
    const ctx = (t: ReturnType<typeof setup>, store: Store, exe = EXE) => ({ ...t.place, node: exe, app: true, store, port: 5290 })

    it('T14.06 a stale command is replaced in place on start; no duplicates (AC 2)', async () => {
      const t = setup(fixture('valid-with-user-hooks'))
      const store = await open()
      const OLD = 'C:/Old/Command Center.exe'
      await startHooks(ctx(t, store, OLD))
      const before = t.json() as Settings
      await startHooks(ctx(t, store))
      const after = t.json() as Settings
      for (const event of HOOK_EVENTS) {
        expect(commands(t, event), event).toEqual([hookCommand(EXE, scriptFile(t.dataDir), true)])
        expect(after.hooks?.[event]).toHaveLength(before.hooks?.[event]?.length ?? 0)
        expect(after.hooks?.[event]?.findIndex((e) => e.hooks.some((h) => h.command.includes(MARKER)))).toBe(before.hooks?.[event]?.findIndex((e) => e.hooks.some((h) => h.command.includes(MARKER))))
      }
      expect({ ...after, hooks: undefined }).toEqual({ ...before, hooks: undefined })
      expect(t.backups()).toHaveLength(2)
      const again = t.text()
      await startHooks(ctx(t, store))
      expect(t.text()).toBe(again)
      expect(t.backups()).toHaveLength(2)
      expect(store.get().meta.hooks?.state).toBe('installed')
    })

    it('T14.06 leaves the other hooks of a mixed entry and its other fields alone', async () => {
      const t = setup(JSON.stringify({ hooks: { Stop: [{ matcher: 'x', hooks: [{ type: 'command', command: `"C:/Old/a.exe" f.mjs ${MARKER}`, timeout: 3 }, { type: 'command', command: 'echo other' }] }] } }))
      const store = await open({ state: 'installed', at: 1, path: t.file })
      await startHooks(ctx(t, store))
      expect(t.json().hooks.Stop).toEqual([{ matcher: 'x', hooks: [{ type: 'command', command: hookCommand(EXE, scriptFile(t.dataDir), true), timeout: 3 }, { type: 'command', command: 'echo other' }] }])
      expect(t.json().hooks.SessionStart).toBeUndefined()
    })

    it('T14.06 abandons the repair when settings.json changes while it works, and logs the reason (negative)', async () => {
      const t = setup(fixture('none'))
      const store = await open()
      await startHooks(ctx(t, store, 'C:/Old/x.exe'))
      const log = vi.fn()
      const real = fs.mkdir
      vi.spyOn(fs, 'mkdir').mockImplementation(async (...args: Parameters<typeof fs.mkdir>) => {
        const made = await real(...args)
        if (String(args[0]).endsWith('backups')) {
          writeFileSync(t.file, '{"someone": "else"}')
          utimesSync(t.file, new Date(NOW), new Date(NOW))
        }
        return made
      })
      await startHooks({ ...ctx(t, store), log })
      expect(t.text()).toBe('{"someone": "else"}')
      expect(log).toHaveBeenCalledWith(expect.stringContaining(REASON.changed))
    })

    it('T14.06 removed stays removed on start (AC 3, Q-044)', async () => {
      const t = setup(fixture('valid-with-user-hooks'))
      const store = await open()
      await startHooks(ctx(t, store, 'C:/Old/Command Center.exe'))
      await removeHooks(ctx(t, store))
      const after = t.text()
      await startHooks(ctx(t, store))
      expect(t.text()).toBe(after)
      expect(after).not.toContain(MARKER)
      expect(store.get().meta.hooks?.state).toBe('removed')
    })

    it('T14.06 entries are not touched on start outside the app', async () => {
      const t = setup(fixture('none'))
      const store = await open()
      await startHooks({ ...ctx(t, store, 'C:/Old/node.exe'), app: false })
      const written = t.text()
      await startHooks({ ...ctx(t, store, NODE), app: false })
      expect(t.text()).toBe(written)
    })
  })
})

describe('what a start does', () => {
  const stores: Store[] = []
  afterEach(async () => {
    await Promise.all(stores.splice(0).map((s) => s.close()))
  })
  const open = async (hooks?: HooksRecord) => {
    const store = await openStore({ load: async () => ({ ...emptyStore(), meta: hooks ? { hooks } : {} }), save: async () => undefined, watch: () => () => undefined })
    stores.push(store)
    return store
  }
  const ctx = (t: ReturnType<typeof setup>, store: Store) => ({ ...t.place, store, port: 5290 })

  it('T12.03 with no record, installs and keeps the record (first run, Q-042)', async () => {
    const t = setup(fixture('valid-with-user-hooks'))
    const store = await open()
    await startHooks(ctx(t, store))
    expect(store.get().meta.hooks).toMatchObject({ state: 'installed', at: NOW, path: t.file })
    expect(ours(t.json().hooks, 'Stop')).toHaveLength(1)
  })

  it('T12.03 after a removal, never installs on its own, with or without a settings file (AC 6, Q-044)', async () => {
    for (const settings of [fixture('valid-with-user-hooks'), undefined]) {
      const t = setup(settings)
      const store = await open()
      await startHooks(ctx(t, store))
      const removed = await removeHooks(ctx(t, store))
      expect(removed.state).toBe('removed')
      expect(store.get().meta.hooks?.state).toBe('removed')
      const after = existsSync(t.file) ? t.text() : undefined
      await startHooks(ctx(t, store))
      await startHooks(ctx(t, store))
      expect(existsSync(t.file) ? t.text() : undefined).toBe(after)
      expect(after ?? '').not.toContain(MARKER)
      expect(store.get().meta.hooks?.state).toBe('removed')
      expect(existsSync(configFile(t.dataDir))).toBe(false)
    }
  })

  it('T12.03 Install hooks adds them back after a removal', async () => {
    const t = setup(fixture('none'))
    const store = await open()
    await startHooks(ctx(t, store))
    await removeHooks(ctx(t, store))
    expect((await installHooks(ctx(t, store))).state).toBe('installed')
    expect(ours(t.json().hooks, 'Stop')).toHaveLength(1)
    expect(store.get().meta.hooks?.state).toBe('installed')
  })

  it('T12.03 installed: rewrites the port and leaves the settings file alone', async () => {
    const t = setup(fixture('none'))
    const store = await open()
    await startHooks(ctx(t, store))
    const written = t.text()
    const token = (JSON.parse(readFileSync(configFile(t.dataDir), 'utf8')) as { token: string }).token
    await startHooks({ ...ctx(t, store), port: 5291 })
    expect(JSON.parse(readFileSync(configFile(t.dataDir), 'utf8'))).toEqual({ port: 5291, token })
    expect(t.text()).toBe(written)
    expect(t.backups()).toHaveLength(1)
  })

  it('T12.03 a failure is recorded, and only a file that changed under us is retried on the next start', async () => {
    const t = setup(fixture('invalid'))
    const store = await open()
    const log = vi.fn()
    await startHooks({ ...ctx(t, store), log })
    expect(store.get().meta.hooks).toEqual({ state: 'failed', at: NOW, reason: REASON.invalid })
    expect(log).toHaveBeenCalledWith(expect.stringContaining(REASON.invalid))
    writeFileSync(t.file, fixture('none'))
    await startHooks(ctx(t, store))
    expect(store.get().meta.hooks?.state).toBe('failed')
    expect(t.text()).not.toContain(MARKER)

    const retry = setup(fixture('none'))
    const second = await open({ state: 'failed', at: 1, reason: REASON.changed })
    await startHooks(ctx(retry, second))
    expect(second.get().meta.hooks?.state).toBe('installed')
  })

  it('T12.03 a failed removal changes nothing, the record included', async () => {
    const t = setup(fixture('none'))
    const store = await open()
    await startHooks(ctx(t, store))
    const record = store.get().meta.hooks
    writeFileSync(t.file, '{ broken')
    expect((await removeHooks(ctx(t, store))).state).toBe('failed')
    expect(store.get().meta.hooks).toEqual(record)
    expect(t.text()).toBe('{ broken')
  })
})
