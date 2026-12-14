import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript script, no types
import { boundary, readImports, walk } from '../scripts/orca-walk.mjs'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'cc-walk-'))
  roots.push(root)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    writeFileSync(path.join(root, name), text)
  }
  return root
}

describe('orca-walk (T22.01)', () => {
  it('T22.01 counts a small tree and keeps runtime and type-only imports apart (AC 1)', () => {
    const root = tree({
      'src/a.ts': "import { b } from './b'\nimport type { T } from './types'\nimport { useThing } from 'react'\nexport const a = b + useThing\nexport type { T }\n",
      'src/b.ts': 'export const b = 1\n',
      'src/types.ts': 'export type T = string\n'
    })
    const runtime = walk(root, ['src/a.ts'])
    expect(runtime.list).toEqual(['src/a.ts', 'src/b.ts'])
    expect([...runtime.packages.keys()]).toEqual(['react'])
    const all = walk(root, ['src/a.ts'], { typeOnly: true })
    expect(all.list).toEqual(['src/a.ts', 'src/b.ts', 'src/types.ts'])
    expect(all.files).toBe(3)
    expect(all.lines).toBeGreaterThan(runtime.lines)
  })

  it('T22.01 reads an import whose names are all type-only as type-only, and a value import as runtime', () => {
    const { imports } = readImports(
      "import { type A, type B } from './types'\nimport { type C, d } from './mixed'\nexport type { E } from './e'\nexport { f } from './f'\nconst g = () => import('./lazy')\n",
      'x.ts'
    )
    expect(imports.map(({ specifier, typeOnly }: { specifier: string; typeOnly: boolean }) => [specifier, typeOnly])).toEqual([
      ['./types', true],
      ['./mixed', false],
      ['./e', true],
      ['./f', false],
      ['./lazy', false]
    ])
  })

  it('T22.01 follows the @/ alias, skips tests and stops at --stop prefixes', () => {
    const root = tree({
      'src/renderer/src/entry.ts': "import { x } from '@/lib/x'\nimport { y } from '@/lib/y.test'\nimport { z } from '@/store/z'\n",
      'src/renderer/src/lib/x.ts': 'export const x = 1\n',
      'src/renderer/src/lib/y.test.ts': 'export const y = 1\n',
      'src/renderer/src/store/z.ts': "import { deep } from './deep'\nexport const z = deep\n",
      'src/renderer/src/store/deep.ts': 'export const deep = 1\n'
    })
    expect(walk(root, ['src/renderer/src/entry.ts']).list).toEqual(['src/renderer/src/entry.ts', 'src/renderer/src/lib/x.ts', 'src/renderer/src/store/deep.ts', 'src/renderer/src/store/z.ts'])
    const cut = walk(root, ['src/renderer/src/entry.ts'], { stop: ['src/renderer/src/store/'] })
    expect(cut.list).toEqual(['src/renderer/src/entry.ts', 'src/renderer/src/lib/x.ts', 'src/renderer/src/store/z.ts'])
  })

  it('T22.01 reports the imports that leave the owned folders, with the names they take', () => {
    const root = tree({
      'src/chat/a.ts': "import { useAppStore } from '../store/index'\nimport { local } from './local'\nexport const a = [useAppStore, local]\n",
      'src/chat/local.ts': 'export const local = 1\n',
      'src/store/index.ts': "import { big } from './big'\nexport const useAppStore = big\n",
      'src/store/big.ts': 'export const big = 1\n'
    })
    const result = walk(root, ['src/chat/a.ts'], { own: ['src/chat/'] })
    expect(result.list).toEqual(['src/chat/a.ts', 'src/chat/local.ts', 'src/store/index.ts'])
    expect(boundary(root, result)).toEqual([
      { to: 'src/store/index.ts', importers: 1, runtime: 1, typeOnly: 0, reach: 2, names: ['useAppStore'], importerList: ['src/chat/a.ts'], sample: ['src/chat/a.ts'] }
    ])
  })
})
