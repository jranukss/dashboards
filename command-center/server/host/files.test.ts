import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { assertInside, readHead, readTail, writeFileAtomic } from './files.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-files-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const record = (i: number) => JSON.stringify({ i, text: `line ${i} é ✓ ${'x'.repeat(i % 300)}` })

/** About 1 MB of JSONL whose last line is half written, the way Claude leaves a transcript mid-turn. */
function halfWrittenJsonl(file: string): number {
  const lines: string[] = []
  let size = 0
  for (let i = 0; size < 1024 * 1024; i++) {
    lines.push(record(i))
    size += Buffer.byteLength(lines[lines.length - 1]) + 1
  }
  const last = record(lines.length)
  writeFileSync(file, lines.join('\n') + '\n' + last.slice(0, last.length / 2))
  return lines.length
}

describe('readTail', () => {
  it('every returned line parses when the last line is half written', async () => {
    const file = path.join(root, 'transcript.jsonl')
    const complete = halfWrittenJsonl(file)
    const lines = await readTail(file, 192 * 1024)
    expect(lines.length).toBeGreaterThan(100)
    const parsed = lines.map((line) => JSON.parse(line) as { i: number })
    // The newest complete record is last; the partial line at the cut and the half-written tail are gone.
    expect(parsed[parsed.length - 1].i).toBe(complete - 1)
    expect(parsed.map((r) => r.i)).toEqual(Array.from({ length: parsed.length }, (_, k) => complete - parsed.length + k))
  })

  it('keeps the first line when the cut falls right after a newline', async () => {
    const file = path.join(root, 'exact.jsonl')
    writeFileSync(file, 'aaaa\nbbbb\ncccc\n')
    expect(await readTail(file, 10)).toEqual(['bbbb', 'cccc'])
    expect(await readTail(file, 9)).toEqual(['cccc'])
  })

  it('reads a short file whole, strips \\r and drops blank lines', async () => {
    const file = path.join(root, 'crlf.jsonl')
    writeFileSync(file, '{"a":1}\r\n\r\n{"b":2}\r\n')
    expect(await readTail(file, 192 * 1024)).toEqual(['{"a":1}', '{"b":2}'])
  })

  it('never splits a multi-byte character at the cut', async () => {
    const file = path.join(root, 'utf8.jsonl')
    writeFileSync(file, '"ééééé"\n"✓✓"\n')
    // The cut lands inside an "é"; that line is dropped, not decoded as a broken character.
    expect(await readTail(file, 12)).toEqual(['"✓✓"'])
  })

  it('an empty file has no lines', async () => {
    const file = path.join(root, 'empty.jsonl')
    writeFileSync(file, '')
    expect(await readTail(file, 1024)).toEqual([])
  })
})

describe('readHead', () => {
  it('drops the partial line at the cut', async () => {
    const file = path.join(root, 'head.jsonl')
    const complete = halfWrittenJsonl(file)
    const lines = await readHead(file, 32 * 1024)
    const parsed = lines.map((line) => JSON.parse(line) as { i: number })
    expect(parsed[0].i).toBe(0)
    expect(parsed.length).toBeLessThan(complete)
  })

  it('keeps the last line when the cut falls on its newline, and drops a half-written end', async () => {
    const file = path.join(root, 'head-exact.jsonl')
    writeFileSync(file, 'aaaa\nbbbb\ncc')
    expect(await readHead(file, 10)).toEqual(['aaaa', 'bbbb'])
    expect(await readHead(file, 9)).toEqual(['aaaa'])
    expect(await readHead(file, 1024)).toEqual(['aaaa', 'bbbb'])
  })
})

describe('writeFileAtomic', () => {
  it('20 parallel writes leave one complete version and no .tmp file', async () => {
    const file = path.join(root, 'store.json')
    const versions = Array.from({ length: 20 }, (_, i) => JSON.stringify({ version: i, body: String(i).repeat(50_000) }))
    await Promise.all(versions.map((v) => writeFileAtomic(file, v)))
    expect(versions).toContain(readFileSync(file, 'utf8'))
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('replaces an existing file', async () => {
    const file = path.join(root, 'replace.json')
    writeFileSync(file, 'old')
    await writeFileAtomic(file, Buffer.from('new'))
    expect(readFileSync(file, 'utf8')).toBe('new')
  })

  it('removes the temp file when the write fails', async () => {
    const file = path.join(root, 'no-such-folder', 'store.json')
    await expect(writeFileAtomic(file, 'x')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('removes the temp file when the rename fails', async () => {
    // A folder in the way: the rename can never replace it.
    const file = path.join(root, 'a-folder')
    mkdirSync(file)
    await expect(writeFileAtomic(file, 'x')).rejects.toThrow()
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it.runIf(process.platform === 'win32')('retries while another program briefly holds the file', async () => {
    const file = path.join(root, 'locked.json')
    writeFileSync(file, 'old')
    // PowerShell opens the file with no sharing for 100 ms, so a rename onto it fails with EPERM until it lets go.
    const script = `$f = [IO.File]::Open('${file}', 'Open', 'ReadWrite', 'None'); 'locked'; Start-Sleep -Milliseconds 100; $f.Close()`
    const holder = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script])
    holder.stdin!.end()
    const exited = new Promise((resolve) => holder.once('exit', resolve))
    await new Promise<void>((resolve) => holder.stdout!.once('data', () => resolve()))
    await writeFileAtomic(file, 'new')
    expect(readFileSync(file, 'utf8')).toBe('new')
    await exited
  }, 20_000)
})

describe('assertInside', () => {
  const data = path.join(root, 'data')
  const project = path.join(root, 'Project')

  it('accepts a path inside the root', () => {
    expect(() => assertInside(data, path.join(data, 'store.json'))).not.toThrow()
    expect(() => assertInside(data, path.join(data, 'conversations', 'x.jsonl'))).not.toThrow()
    expect(() => assertInside(project, path.join(project, 'CLAUDE.md'))).not.toThrow()
  })

  it('throws for a write target outside the data folder', () => {
    expect(() => assertInside(data, path.join(root, 'elsewhere.json'))).toThrow(/outside/)
    expect(() => assertInside(data, path.join(os.homedir(), '.claude', 'settings.json'))).toThrow(/outside/)
    expect(() => assertInside(data, data + '-evil' + path.sep + 'store.json')).toThrow(/outside/)
  })

  it('throws for .. that climbs out, and for the root itself', () => {
    expect(() => assertInside(data, path.join(data, '..', 'store.json'))).toThrow(/outside/)
    expect(() => assertInside(data, data + path.sep + '..' + path.sep + '..' + path.sep + 'x')).toThrow(/outside/)
    expect(() => assertInside(data, data)).toThrow(/outside/)
  })

  it('throws for a relative target, which would depend on the server cwd', () => {
    expect(() => assertInside(data, 'store.json')).toThrow(/outside/)
  })

  it.runIf(process.platform === 'win32')('compares case-insensitively on win32', () => {
    expect(() => assertInside(project, path.join(project.toLowerCase(), 'CLAUDE.md'))).not.toThrow()
  })
})
