import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error plain JavaScript script, no types
import { needsBuild } from '../scripts/app.mjs'

const roots: string[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function touch(root: string, file: string, ageSeconds: number) {
  const target = path.join(root, file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, 'x')
  const when = new Date(Date.now() - ageSeconds * 1000)
  utimesSync(target, when, when)
}

function project(builtAge: number, sourceAge: number) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'cc-app-'))
  roots.push(root)
  for (const file of ['out/main/index.js', 'out/main/host.js', 'out/preload/preload.cjs', 'out/renderer/index.html', 'out/renderer/electron/startup/index.html']) touch(root, file, builtAge)
  touch(root, 'server/app.ts', sourceAge)
  touch(root, 'package.json', sourceAge)
  return root
}

describe('npm run app: when to build', () => {
  it('builds when nothing is built', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'cc-app-'))
    roots.push(root)
    expect(needsBuild(root)).toBe(true)
  })

  it('builds when a source is newer than the build, not otherwise', () => {
    expect(needsBuild(project(100, 10))).toBe(true)
    expect(needsBuild(project(10, 100))).toBe(false)
  })

  it('builds when one built file is missing', () => {
    const root = project(10, 100)
    rmSync(path.join(root, 'out', 'main', 'host.js'))
    expect(needsBuild(root)).toBe(true)
  })

  it('ignores test files', () => {
    const root = project(10, 100)
    touch(root, 'server/app.test.ts', 1)
    expect(needsBuild(root)).toBe(false)
  })

  it('builds when the bundle was made without the fake SDK and the app specs want it, and the other way round (CR20.03-02)', () => {
    const root = project(10, 100)
    expect(needsBuild(root)).toBe(false)
    vi.stubEnv('CC_BUNDLE_FAKE_SDK', '1')
    expect(needsBuild(root)).toBe(true)
    writeFileSync(path.join(root, 'out', '.flavour'), 'fake-sdk')
    expect(needsBuild(root)).toBe(false)
    vi.stubEnv('CC_BUNDLE_FAKE_SDK', '')
    expect(needsBuild(root)).toBe(true)
  })
})
