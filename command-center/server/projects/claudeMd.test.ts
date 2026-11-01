import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { CLAUDE_MD_MAX_BYTES, createClaudeMd, defaultEol, hasClaudeMd, overwriteClaudeMd, readClaudeMd } from './claudeMd.ts'

const CRLF = String.fromCharCode(13, 10)
const BOM = String.fromCharCode(0xfeff)
const file = (dir: string) => path.join(dir, 'CLAUDE.md')

let root = ''
beforeEach(() => {
  root = tempFolder('cc-claude-md-')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

describe('hasClaudeMd', () => {
  it('T05.03 is true for a file, false for none and for a folder named CLAUDE.md', async () => {
    writeFileSync(path.join(root, 'CLAUDE.md'), 'x')
    expect(await hasClaudeMd(root)).toBe(true)
    const none = path.join(root, 'none')
    const asFolder = path.join(root, 'as-folder')
    mkdirSync(path.join(asFolder, 'CLAUDE.md'), { recursive: true })
    mkdirSync(none)
    expect(await hasClaudeMd(none)).toBe(false)
    expect(await hasClaudeMd(asFolder)).toBe(false)
  })
})

describe('createClaudeMd', () => {
  it('T05.03 writes the text byte for byte in the given line endings: LF, CRLF and non-ASCII, no BOM', async () => {
    const cases: Array<[string, 'lf' | 'crlf', string]> = [
      ['one\ntwo\n\nthree', 'lf', 'one\ntwo\n\nthree'],
      ['one\ntwo\n', 'crlf', 'one' + CRLF + 'two' + CRLF],
      ['one' + CRLF + 'two\r', 'crlf', 'one' + CRLF + 'two' + CRLF],
      ['one' + CRLF + 'two', 'lf', 'one\ntwo'],
      ['Café ñ 日本語 🙂\n', 'lf', 'Café ñ 日本語 🙂\n'],
    ]
    for (const [i, [text, eol, bytes]] of cases.entries()) {
      const dir = path.join(root, `d${i}`)
      mkdirSync(dir)
      await createClaudeMd(dir, text, eol)
      expect(readFileSync(file(dir))).toEqual(Buffer.from(bytes, 'utf8'))
    }
  })

  it('T05.05 a new file gets the platform line endings (CRLF on Windows) unless told otherwise, and answers its mtime', async () => {
    expect(defaultEol('win32')).toBe('crlf')
    expect(defaultEol('linux')).toBe('lf')
    const mtime = await createClaudeMd(root, 'a\nb\n')
    expect(readFileSync(file(root), 'utf8')).toBe(defaultEol() === 'crlf' ? 'a' + CRLF + 'b' + CRLF : 'a\nb\n')
    expect(mtime).toBe(statSync(file(root)).mtimeMs)
  })

  it('T05.03 never overwrites an existing file (negative)', async () => {
    writeFileSync(path.join(root, 'CLAUDE.md'), 'mine\r\n')
    await expect(createClaudeMd(root, 'other', 'crlf')).rejects.toMatchObject({ code: 'EEXIST' })
    expect(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8')).toBe('mine\r\n')
  })

  it('T05.03 leaves no file behind when the folder is missing', async () => {
    await expect(createClaudeMd(path.join(root, 'gone'), 'x')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(existsSync(path.join(root, 'gone'))).toBe(false)
  })

  it('exports the 1 MB limit', () => {
    expect(CLAUDE_MD_MAX_BYTES).toBe(1_000_000)
  })
})

describe('readClaudeMd', () => {
  it("T05.05 gives the text with LF line breaks, the file's own line ending and its mtime", async () => {
    writeFileSync(file(root), 'one' + CRLF + 'two' + CRLF)
    expect(await readClaudeMd(root)).toEqual({ text: 'one\ntwo\n', eol: 'crlf', mtime: statSync(file(root)).mtimeMs })
    const lf = path.join(root, 'lf')
    mkdirSync(lf)
    writeFileSync(file(lf), 'one\ntwo\n')
    expect(await readClaudeMd(lf)).toMatchObject({ text: 'one\ntwo\n', eol: 'lf' })
  })

  it('T05.05 a file with mixed endings takes the first one; a one-line file takes the platform default; a BOM is not part of the text', async () => {
    writeFileSync(file(root), 'a\nb' + CRLF + 'c' + CRLF)
    expect(await readClaudeMd(root)).toMatchObject({ text: 'a\nb\nc\n', eol: 'lf' })
    writeFileSync(file(root), BOM + 'only')
    expect(await readClaudeMd(root)).toMatchObject({ text: 'only', eol: defaultEol() })
  })

  it('T05.05 refuses a file over 1 MB with EFBIG, and a folder named CLAUDE.md (negative)', async () => {
    writeFileSync(file(root), 'a'.repeat(CLAUDE_MD_MAX_BYTES + 1))
    await expect(readClaudeMd(root)).rejects.toMatchObject({ code: 'EFBIG' })
    const asFolder = path.join(root, 'as-folder')
    mkdirSync(path.join(asFolder, 'CLAUDE.md'), { recursive: true })
    await expect(readClaudeMd(asFolder)).rejects.toMatchObject({ code: expect.stringMatching(/^(EISDIR|EPERM)$/) })
  })
})

describe('overwriteClaudeMd', () => {
  it("T05.05 CRLF kept on save: LF text from the editor is written with the file's CRLF, and the new mtime comes back (AC 2)", async () => {
    writeFileSync(file(root), 'one' + CRLF + 'two' + CRLF)
    const { mtime } = await readClaudeMd(root)
    const saved = await overwriteClaudeMd(root, 'one\ntwo\nthree\n', mtime)
    expect(readFileSync(file(root))).toEqual(Buffer.from('one' + CRLF + 'two' + CRLF + 'three' + CRLF))
    expect(saved).toEqual({ ok: true, mtime: statSync(file(root)).mtimeMs })
  })

  it('T05.05 LF kept on an LF file, and a BOM kept on a BOM file', async () => {
    writeFileSync(file(root), BOM + 'a\nb\n')
    const { mtime } = await readClaudeMd(root)
    await overwriteClaudeMd(root, 'a\nb\nc\n', mtime)
    expect(readFileSync(file(root))).toEqual(Buffer.from(BOM + 'a\nb\nc\n', 'utf8'))
  })

  it('T05.05 a changed mtime writes nothing and answers the disk version (AC 3, negative)', async () => {
    writeFileSync(file(root), 'one' + CRLF)
    const { mtime } = await readClaudeMd(root)
    writeFileSync(file(root), 'changed elsewhere' + CRLF)
    utimesSync(file(root), new Date(), new Date(Date.now() + 5000))
    const answer = await overwriteClaudeMd(root, 'mine\n', mtime)
    expect(answer).toEqual({ ok: false, disk: { text: 'changed elsewhere\n', eol: 'crlf', mtime: statSync(file(root)).mtimeMs } })
    expect(readFileSync(file(root), 'utf8')).toBe('changed elsewhere' + CRLF)
  })

  it('T05.05 overwrites with the disk mtime from a conflict (Overwrite)', async () => {
    writeFileSync(file(root), 'one' + CRLF)
    const stale = (await readClaudeMd(root)).mtime
    utimesSync(file(root), new Date(), new Date(Date.now() + 5000))
    const answer = await overwriteClaudeMd(root, 'mine\n', stale)
    if (answer.ok) throw new Error('expected a conflict')
    await overwriteClaudeMd(root, 'mine\n', answer.disk.mtime)
    expect(readFileSync(file(root), 'utf8')).toBe('mine' + CRLF)
  })

  it('T05.05 a file deleted since it was opened is written again', async () => {
    writeFileSync(file(root), 'x')
    const { mtime } = await readClaudeMd(root)
    rmSync(file(root))
    expect(await overwriteClaudeMd(root, 'back\n', mtime)).toMatchObject({ ok: true })
    expect(readFileSync(file(root), 'utf8')).toBe(defaultEol() === 'crlf' ? 'back' + CRLF : 'back\n')
  })

  it('T05.05 a read-only file rejects and keeps its text (negative)', async () => {
    writeFileSync(file(root), 'locked' + CRLF)
    const { mtime } = await readClaudeMd(root)
    chmodSync(file(root), 0o444)
    try {
      await expect(overwriteClaudeMd(root, 'mine\n', mtime)).rejects.toMatchObject({ code: expect.stringMatching(/^(EPERM|EACCES)$/) })
      expect(readFileSync(file(root), 'utf8')).toBe('locked' + CRLF)
    } finally {
      chmodSync(file(root), 0o644)
    }
  })
})
