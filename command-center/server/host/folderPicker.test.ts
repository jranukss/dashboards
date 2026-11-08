import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { pickerEnv, pickFolder } from './folderPicker.ts'
import { hostEnv } from './paths.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-picker-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** A stand-in for powershell.exe: records its arguments, waits `delayMs`, prints `answer` and exits with `code`. */
function stub(name: string, answer: string, { delayMs = 0, code = 0 } = {}) {
  const file = path.join(root, `${name}.mjs`)
  writeFileSync(
    file,
    `import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(path.join(root, `${name}.args.json`))}, JSON.stringify(process.argv.slice(2)))
setTimeout(() => { process.stdout.write(${JSON.stringify(answer)}); process.exit(${code}) }, ${delayMs})
`,
  )
  return file
}

const host = hostEnv({}, 'win32')

describe('pickFolder', () => {
  it('T05.04 returns the chosen folder, non-ASCII characters intact, and runs PowerShell as ADR-008 says', async () => {
    const chosen = path.win32.join('C:', 'Users', 'Juan', 'Niño ü 日本')
    const program = stub('picked', JSON.stringify({ path: chosen }) + '\r\n')
    expect(await pickFolder({ host, program })).toEqual({ path: chosen })
    const args = JSON.parse(readFileSync(path.join(root, 'picked.args.json'), 'utf8')) as string[]
    expect(args.slice(0, 3)).toEqual(['-NoProfile', '-STA', '-EncodedCommand'])
    const script = Buffer.from(args[3], 'base64').toString('utf16le')
    expect(script).toContain('FolderBrowserDialog')
    expect(script).toContain('$owner.TopMost = $true')
  })

  it('T05.04 returns cancelled when the dialog is cancelled (AC 3)', async () => {
    expect(await pickFolder({ host, program: stub('cancelled', '{"cancelled":true}\n') })).toEqual({ cancelled: true })
  })

  it('T05.04 a second pick while the dialog is open is busy and starts no second program (AC 4)', async () => {
    const first = pickFolder({ host, program: stub('slow', '{"cancelled":true}', { delayMs: 600 }) })
    const second = await pickFolder({ host, program: stub('second', '{"cancelled":true}') })
    expect(second).toEqual({ busy: true })
    expect(() => readFileSync(path.join(root, 'second.args.json'))).toThrow()
    expect(await first).toEqual({ cancelled: true })
    expect(await pickFolder({ host, program: stub('after', '{"path":"D:/y"}') })).toEqual({ path: 'D:/y' })
  })

  it('T05.04 closes the dialog and fails after the timeout, then frees the picker', async () => {
    const started = Date.now()
    const result = await pickFolder({ host, program: stub('hang', '', { delayMs: 30_000 }), timeoutMs: 300 })
    expect(result).toEqual({ error: 'The folder picker timed out.' })
    expect(Date.now() - started).toBeLessThan(5_000)
    expect(await pickFolder({ host, program: stub('again', '{"cancelled":true}') })).toEqual({ cancelled: true })
  })

  it('T05.04 reports a failed, garbled or missing program as an error', async () => {
    expect(await pickFolder({ host, program: stub('failed', '', { code: 1 }) })).toEqual({ error: 'The folder picker exited with code 1.' })
    expect(await pickFolder({ host, program: stub('garbled', 'not json') })).toMatchObject({ error: expect.any(String) })
    expect(await pickFolder({ host, program: stub('empty-path', '{"path":""}') })).toMatchObject({ error: expect.any(String) })
    expect(await pickFolder({ host, program: path.join(root, 'no-such-program.exe') })).toMatchObject({ error: expect.stringContaining('ENOENT') })
  })

  it('T05.04 PowerShell gets the real USERPROFILE when CC_REAL_USERPROFILE is set, the environment unchanged otherwise', async () => {
    const fake = hostEnv({ USERPROFILE: 'X:/fake', APPDATA: 'X:/fake', CC_REAL_USERPROFILE: 'X:/real' }, 'win32')
    expect(pickerEnv(fake)).toEqual({ USERPROFILE: 'X:/real', APPDATA: 'X:/fake', CC_REAL_USERPROFILE: 'X:/real' })
    const plain = hostEnv({ USERPROFILE: 'X:/fake' }, 'win32')
    expect(pickerEnv(plain)).toBe(plain.env)
    const file = path.join(root, 'profile.mjs')
    writeFileSync(file, "process.stdout.write(JSON.stringify({ path: process.env.USERPROFILE }))")
    expect(await pickFolder({ host: fake, program: file })).toEqual({ path: 'X:/real' })
  })

  it('T05.04 only works on Windows', async () => {
    expect(await pickFolder({ host: hostEnv({}, 'linux') })).toEqual({ error: 'The folder picker only works on Windows.' })
  })
})
