import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { HISTORY_DIRS } from './provisionHistory.ts'
import { provisionAccount } from './provision.ts'
import type { SurfaceReport } from './provision.ts'

const root = tempFolder('cc provision ')
afterAll(() => removeSandbox(root))

const SENTINEL = 'CC-SECRET-SENTINEL'
const platform = process.platform
let n = 0
let userHome: string
let defaultHome: string
let accountHome: string
const write = (file: string, text: string) => {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
const outcomes = (report: SurfaceReport[]) => Object.fromEntries(report.map((r) => [r.surface, r.outcome]))
const provision = (more: { userHome?: string; defaultHome?: string } = {}) => provisionAccount({ defaultHome, accountHome, platform, userHome, ...more })

/** Every file and folder under `dir` with a digest of each file's bytes, links not followed. */
function tree(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name)
    const link = lstatSync(file).isSymbolicLink()
    out[file] = link ? `link:${readlinkSync(file)}` : e.isDirectory() ? 'dir' : createHash('sha256').update(readFileSync(file)).digest('hex')
    if (!link && e.isDirectory()) Object.assign(out, tree(file))
  }
  return out
}

beforeEach(() => {
  const base = path.join(root, `case-${++n}`)
  userHome = path.join(base, 'user')
  defaultHome = path.join(userHome, '.claude')
  accountHome = path.join(base, 'data', 'claude-accounts', 'acc-work0001', 'home')
  write(path.join(defaultHome, 'CLAUDE.md'), '# Juan\n')
  write(path.join(defaultHome, 'skills', 'review', 'SKILL.md'), 'review')
  write(path.join(defaultHome, 'agents', 'helper.md'), 'helper')
  write(path.join(defaultHome, 'projects', 'C--work', 'abc.jsonl'), '{}\n')
  write(path.join(defaultHome, 'sessions', '1.json'), '{"pid":1}')
  write(path.join(defaultHome, 'settings.json'), JSON.stringify({ model: 'opus', hooks: { Stop: [{ command: 'cc' }] } }))
  write(path.join(defaultHome, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: SENTINEL } }))
  write(path.join(userHome, '.claude.json'), JSON.stringify({ theme: 'dark', oauthAccount: { emailAddress: 'juan@example.test' }, userID: SENTINEL }))
})

describe('provisionAccount', () => {
  it('T21.02 links folders, keeps sessions per home, imports CLAUDE.md', async () => {
    const report = await provision()
    expect(outcomes(report)).toMatchObject({ skills: 'linked', agents: 'linked', projects: 'linked', 'CLAUDE.md': 'copied', 'settings.json': 'synced', '.claude.json': 'synced' })
    for (const name of ['skills', 'agents', 'projects']) {
      expect(lstatSync(path.join(accountHome, name)).isSymbolicLink(), name).toBe(true)
      expect(realpathSync(path.join(accountHome, name))).toBe(realpathSync(path.join(defaultHome, name)))
    }
    expect(readFileSync(path.join(accountHome, 'skills', 'review', 'SKILL.md'), 'utf8')).toBe('review')
    expect(() => lstatSync(path.join(accountHome, 'sessions'))).toThrow()
    expect(readFileSync(path.join(accountHome, 'CLAUDE.md'), 'utf8')).toBe('@~/.claude/CLAUDE.md\n')
    expect(report.map((r) => r.surface)).not.toContain('sessions')
  })

  it('copies CLAUDE.md when the default home is not ~/.claude', async () => {
    const custom = path.join(userHome, 'elsewhere')
    write(path.join(custom, 'CLAUDE.md'), '# custom\n')
    expect(outcomes(await provision({ defaultHome: custom }))['CLAUDE.md']).toBe('copied')
    expect(readFileSync(path.join(accountHome, 'CLAUDE.md'), 'utf8')).toBe('# custom\n')
  })

  it.runIf(process.platform === 'win32')('T21.02 AC 9 linked folders are junctions, made without admin rights', async () => {
    await provision()
    expect(lstatSync(path.join(accountHome, 'skills')).isSymbolicLink()).toBe(true)
    expect(statSync(path.join(accountHome, 'skills')).isDirectory()).toBe(true)
  })

  it('T21.02 .claude.json never takes oauthAccount, and keeps the account own', async () => {
    write(path.join(accountHome, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'work@example.test' }, own: 1 }))
    await provision()
    const state = json(path.join(accountHome, '.claude.json'))
    expect(state).toMatchObject({ theme: 'dark', own: 1, oauthAccount: { emailAddress: 'work@example.test' } })
    expect(state).not.toHaveProperty('userID')
  })

  it('T21.02 .claude.json of a fresh account has no oauthAccount at all', async () => {
    await provision()
    expect(json(path.join(accountHome, '.claude.json'))).toEqual({ theme: 'dark' })
  })

  it('T21.02 second run is all unchanged', async () => {
    for (const name of HISTORY_DIRS) write(path.join(defaultHome, name, 'keep.txt'), name)
    await provision()
    const second = await provision()
    expect(second.length).toBeGreaterThan(5)
    expect(new Set(second.map((r) => r.outcome))).toEqual(new Set(['unchanged']))
  })

  it('T21.02 an identical hooks entry is unchanged, and a settings.json equal to the default is not rewritten', async () => {
    write(path.join(accountHome, 'settings.json'), JSON.stringify({ hooks: { Stop: [{ command: 'cc' }] }, model: 'opus' }))
    const before = statSync(path.join(accountHome, 'settings.json')).mtimeMs
    expect(outcomes(await provision())['settings.json']).toBe('unchanged')
    expect(statSync(path.join(accountHome, 'settings.json')).mtimeMs).toBe(before)
  })

  it('T21.02 one failed surface does not stop the rest', async () => {
    // A folder where the account's settings.json should be cannot be read as a file.
    mkdirSync(path.join(accountHome, 'settings.json'), { recursive: true })
    const report = await provision()
    const failed = report.find((r) => r.surface === 'settings.json')
    expect(failed).toMatchObject({ outcome: 'failed' })
    expect(failed?.error).toBeTruthy()
    expect(outcomes(report)).toMatchObject({ skills: 'linked', projects: 'linked', 'CLAUDE.md': 'copied', '.claude.json': 'synced' })
  })

  it('T21.02 a default settings.json that does not parse fails that surface only', async () => {
    write(path.join(defaultHome, 'settings.json'), '{"model": "opus",}')
    const report = await provision()
    expect(outcomes(report)).toMatchObject({ 'settings.json': 'failed', skills: 'linked' })
  })

  it('T21.02 a default settings.json with a byte-order mark is read', async () => {
    write(path.join(defaultHome, 'settings.json'), `\uFEFF${JSON.stringify({ model: 'haiku' })}`)
    await provision()
    expect(json(path.join(accountHome, 'settings.json'))).toEqual({ model: 'haiku' })
  })

  it('T21.02 the default home tree is unchanged and no login reaches the account', async () => {
    const before = tree(defaultHome)
    const stateBefore = readFileSync(path.join(userHome, '.claude.json'), 'utf8')
    await provision()
    await provision()
    expect(tree(defaultHome)).toEqual(before)
    expect(readFileSync(path.join(userHome, '.claude.json'), 'utf8')).toBe(stateBefore)
    const names = Object.keys(tree(accountHome)).map((f) => path.relative(accountHome, f))
    expect(names.filter((f) => f.startsWith('.credentials'))).toEqual([])
    // Files only: the links lead into the default home, which holds the sentinel by design.
    for (const file of Object.keys(tree(path.dirname(accountHome)))) {
      if (lstatSync(file).isFile()) expect(readFileSync(file, 'utf8'), file).not.toContain(SENTINEL)
    }
  })

  it('T21.02 a folder the account already filled stays its own', async () => {
    write(path.join(accountHome, 'projects', 'own', 'x.jsonl'), '{}\n')
    const report = await provision()
    expect(outcomes(report).projects).toBe('user-owned')
    expect(lstatSync(path.join(accountHome, 'projects')).isSymbolicLink()).toBe(false)
    expect(readFileSync(path.join(accountHome, 'projects', 'own', 'x.jsonl'), 'utf8')).toBe('{}\n')
  })

  it('T21.02 an empty folder Claude made in the account is replaced by the link', async () => {
    mkdirSync(path.join(accountHome, 'skills'), { recursive: true })
    expect(outcomes(await provision()).skills).toBe('linked')
  })

  it('T21.02 a skills folder that is Juan own link is followed', async () => {
    const real = path.join(userHome, 'my-skills')
    write(path.join(real, 'one', 'SKILL.md'), 'one')
    rmSync(path.join(defaultHome, 'skills'), { recursive: true })
    symlinkSync(real, path.join(defaultHome, 'skills'), platform === 'win32' ? 'junction' : 'dir')
    expect(outcomes(await provision()).skills).toBe('linked')
    expect(readFileSync(path.join(accountHome, 'skills', 'one', 'SKILL.md'), 'utf8')).toBe('one')
  })

  it('T21.02 a missing default home still completes with the rest absent', async () => {
    const report = await provision({ defaultHome: path.join(userHome, 'nowhere') })
    expect(outcomes(report)).toMatchObject({ projects: 'absent', 'settings.json': 'unchanged', '.claude.json': 'absent' })
  })

  it('T21.02 saved copies and hidden files in the default home are not copied', async () => {
    write(path.join(defaultHome, 'settings.json.bak'), '{}')
    write(path.join(defaultHome, 'keybindings.json'), '{}')
    write(path.join(defaultHome, '.hidden'), 'x')
    await provision()
    expect(readdirSync(accountHome).sort()).toEqual(expect.arrayContaining(['keybindings.json']))
    expect(readdirSync(accountHome)).not.toContain('settings.json.bak')
    expect(readdirSync(accountHome)).not.toContain('.hidden')
  })
})
