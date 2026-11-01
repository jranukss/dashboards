import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { CLAUDE_MD_MAX_BYTES, createClaudeMd, hasClaudeMd } from './claudeMd.ts'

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
  it('T05.03 writes the text byte for byte: LF, CRLF and non-ASCII, no BOM', async () => {
    for (const [i, text] of ['one\ntwo\n\nthree', 'one\r\ntwo\r\n', 'Café ñ 日本語 🙂\n'].entries()) {
      const dir = path.join(root, `d${i}`)
      mkdirSync(dir)
      await createClaudeMd(dir, text)
      expect(readFileSync(path.join(dir, 'CLAUDE.md'))).toEqual(Buffer.from(text, 'utf8'))
    }
  })

  it('T05.03 never overwrites an existing file (negative)', async () => {
    writeFileSync(path.join(root, 'CLAUDE.md'), 'mine\r\n')
    await expect(createClaudeMd(root, 'other')).rejects.toMatchObject({ code: 'EEXIST' })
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
