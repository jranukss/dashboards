import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const here = import.meta.dirname
const source = path.resolve(here, '..', '..', 'handoff', 'v2', 'tray')
const copy = path.join(here, 'tray')

describe('T14.07 tray assets', () => {
  it('build/tray matches handoff/v2/tray byte for byte (8 files)', () => {
    const names = readdirSync(source).sort()
    expect(names).toHaveLength(8)
    expect(readdirSync(copy).filter((name) => name !== 'README.md').sort()).toEqual(names)
    for (const name of names) expect(readFileSync(path.join(copy, name)).equals(readFileSync(path.join(source, name))), name).toBe(true)
  })

  it('every tray file is tracked (the *.png ignore rule needs git add -f)', () => {
    const ignored = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'tray'], { cwd: here, encoding: 'utf8' })
    expect(ignored.trim()).toBe('')
  })
})
