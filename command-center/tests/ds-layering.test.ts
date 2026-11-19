import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const ds = path.join(import.meta.dirname, '..', 'src', 'ds')
const files = (readdirSync(ds, { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && !f.startsWith('gallery'))

/** The gallery is dev-only and may wire real features (the toast queue); the components may not. */
test('T16.01 the src/ds components import nothing from src/data or src/features and never fetch (layering)', () => {
  expect(files.length).toBeGreaterThan(30)
  const offenders = files.filter((f) =>
    readFileSync(path.join(ds, f), 'utf8')
      .split('\n')
      .some((line) => /^\s*(import|export)\b.*from\s+['"][^'"]*\/(data|features)\//.test(line) || /\bfetch\(/.test(line)),
  )
  expect(offenders).toEqual([])
})
