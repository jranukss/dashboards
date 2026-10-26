import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')
const source = (file: string) => readFileSync(path.join(root, file), 'utf8')

test('T01.13 the three files that start child processes allow them 20 s', () => {
  for (const file of ['server/command/parse.test.ts', 'server/host/machine.test.ts', 'tests/fixtures/fixtures.test.ts']) {
    expect(source(file), file).toContain('vi.setConfig({ testTimeout: 20_000 })')
  }
})

test('T01.13 the global test timeout stays at the 5 s default (negative)', () => {
  expect(source('vitest.config.ts')).not.toMatch(/testTimeout/)
})
