import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { appFolders, notProjectKind, resolveFolder, sameFolder } from './folders.ts'

const win32 = process.platform === 'win32'
const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-folders-')))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** The Windows 8.3 short form of a path, as `cmd` prints it. */
function shortPath(p: string): string {
  // cmd parses its own command line, so it is passed verbatim rather than quoted by Node.
  const result = spawnSync('cmd.exe', ['/d /s /c "for %I in ("' + p + '") do @echo %~sI"'], { windowsVerbatimArguments: true, encoding: 'utf8' })
  return result.stdout.trim()
}

describe('resolveFolder', () => {
  it.runIf(win32)('an 8.3 short path resolves to the long form', async () => {
    const long = path.join(root, 'A long project folder name')
    mkdirSync(long)
    const short = shortPath(long)
    expect(short).not.toBe(long) // 8.3 names are on for this volume, so the check is real
    expect(short).toContain('~')
    expect(await resolveFolder(short)).toEqual({ ok: true, path: long })
  })

  it('returns the canonical path without a trailing separator', async () => {
    const dir = path.join(root, 'trailing')
    mkdirSync(dir)
    expect(await resolveFolder(dir + path.sep)).toEqual({ ok: true, path: dir })
  })

  it.runIf(win32)('returns the on-disk case for a differently cased path', async () => {
    const dir = path.join(root, 'MixedCase')
    mkdirSync(dir)
    expect(await resolveFolder(dir.toLowerCase())).toEqual({ ok: true, path: dir })
  })

  it('a file is not-folder', async () => {
    const file = path.join(root, 'file.txt')
    writeFileSync(file, 'x')
    expect(await resolveFolder(file)).toEqual({ ok: false, reason: 'not-folder' })
  })

  it('a missing path is missing', async () => {
    expect(await resolveFolder(path.join(root, 'nope'))).toEqual({ ok: false, reason: 'missing' })
    expect(await resolveFolder(path.join(root, 'file.txt', 'below'))).toEqual({ ok: false, reason: 'missing' })
  })

  it('a relative path is not-absolute, with no fallback to the server cwd', async () => {
    // "." and "server" both exist relative to the test's cwd; they must still be refused.
    for (const input of ['.', 'server', './server', '..', ''])
      expect(await resolveFolder(input), input).toEqual({ ok: false, reason: 'not-absolute' })
  })

  it.runIf(win32)('a drive-relative or rooted path without a drive is not-absolute', async () => {
    expect(await resolveFolder('C:Users')).toEqual({ ok: false, reason: 'not-absolute' })
    expect(await resolveFolder('\\Windows')).toEqual({ ok: false, reason: 'not-absolute' })
  })

  it('input that is not a string is not-absolute', async () => {
    for (const input of [undefined, null, 42, { path: root }, [root]])
      expect(await resolveFolder(input)).toEqual({ ok: false, reason: 'not-absolute' })
  })

  it.runIf(win32)('a folder that denies access is cant-enter', async () => {
    const dir = path.join(root, 'locked')
    mkdirSync(dir)
    const user = os.userInfo().username
    execFileSync('icacls', [dir, '/deny', `${user}:(OI)(CI)(RX)`])
    try {
      expect(await resolveFolder(dir)).toEqual({ ok: false, reason: 'cant-enter' })
    } finally {
      execFileSync('icacls', [dir, '/remove:d', user])
    }
  })

  it.skipIf(win32)('a folder without execute permission is cant-enter', async () => {
    const dir = path.join(root, 'locked')
    mkdirSync(dir, { mode: 0o600 })
    expect(await resolveFolder(dir)).toEqual({ ok: false, reason: 'cant-enter' })
  })
})

describe('sameFolder', () => {
  it('is case-insensitive on win32', () => {
    expect(sameFolder('C:\\Users\\X\\Proj', 'c:\\users\\x\\proj', 'win32')).toBe(true)
  })

  it('is case-insensitive on darwin and case-sensitive on linux', () => {
    expect(sameFolder('/Users/x/Proj', '/users/x/proj', 'darwin')).toBe(true)
    expect(sameFolder('/home/x/Proj', '/home/x/proj', 'linux')).toBe(false)
    expect(sameFolder('/home/x/proj', '/home/x/proj', 'linux')).toBe(true)
  })

  it('ignores trailing separators and mixed slashes', () => {
    expect(sameFolder('C:\\Users\\X\\Proj\\', 'C:/Users/X/Proj', 'win32')).toBe(true)
    expect(sameFolder('/home/x/proj/', '/home/x/proj', 'linux')).toBe(true)
  })

  it('a parent or sibling is not the same folder', () => {
    expect(sameFolder('C:\\Users\\X', 'C:\\Users\\X\\Proj', 'win32')).toBe(false)
    expect(sameFolder('C:\\Users\\X\\Proj', 'C:\\Users\\X\\Proj2', 'win32')).toBe(false)
  })

  it('UNC paths compare like any other', () => {
    expect(sameFolder('\\\\Server\\Share\\Proj', '\\\\server\\share\\proj\\', 'win32')).toBe(true)
  })
})

describe('notProjectKind', () => {
  // Only compared, never touched: notProjectKind does not read the disk. A made-up user folder,
  // because node-setup points the real home at a temp folder, and everything under it is temp.
  const user = path.join(path.parse(root).root, 'Users', 'someone')
  const data = path.join(user, 'apps', 'command-center', 'data')

  it('the home folder itself is home', () => {
    // Read here, after node-setup's stubs apply, so the test and notProjectKind see the same home.
    const home = os.homedir()
    expect(notProjectKind(home, [])).toBe('home')
    expect(notProjectKind(home + path.sep, [])).toBe('home')
    if (win32) expect(notProjectKind(home.toUpperCase(), [])).toBe('home')
  })

  it('temp, AppData and scratchpad folders are temp', () => {
    expect(notProjectKind(os.tmpdir(), [])).toBe('temp')
    expect(notProjectKind(path.join(os.tmpdir(), 'x', 'y'), [])).toBe('temp')
    expect(notProjectKind(path.join(user, 'AppData', 'Roaming', 'Thing'), [])).toBe('temp')
    expect(notProjectKind(path.join(user, 'work', 'tmp'), [])).toBe('temp')
    expect(notProjectKind(path.join(user, 'x', 'scratchpad', 'y'), [])).toBe('temp')
  })

  it("the app's own data folders are temp", () => {
    expect(notProjectKind(data, [data])).toBe('temp')
    expect(notProjectKind(path.join(data, 'conversations'), [data])).toBe('temp')
    if (win32) expect(notProjectKind(data.toUpperCase(), [data])).toBe('temp')
  })

  it('a normal project folder is a project', () => {
    expect(notProjectKind(path.join(user, 'Documents', 'dashboards'), [data])).toBeUndefined()
    expect(notProjectKind(path.join(user, 'Documents', 'temperature-app'), [data])).toBeUndefined()
    expect(notProjectKind(data + '-old', [data])).toBeUndefined()
    expect(notProjectKind(path.dirname(user), [])).toBeUndefined()
  })
})

describe('appFolders', () => {
  it('T05.09 gives the configured and the real form; only the configured one when the folder is missing (AC 1, AC 7)', async () => {
    const real = path.join(root, 'app-data')
    const link = path.join(root, 'app-data-link')
    mkdirSync(real)
    symlinkSync(real, link, 'junction')
    expect(await appFolders(link)).toEqual([link, real])
    const missing = path.join(root, 'not-yet')
    expect(await appFolders(missing)).toEqual([missing])
  })
})
