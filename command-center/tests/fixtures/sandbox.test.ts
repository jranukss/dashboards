import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'
import { makeSandbox, removeSandbox } from './sandbox.ts'

test('makeSandbox creates under test-results/sandbox and removeSandbox deletes it', () => {
  const dir = makeSandbox('T01.11')
  expect(path.relative(path.join(import.meta.dirname, '..', '..', 'test-results', 'sandbox'), dir)).toMatch(/^T01\.11-[^\\/]+$/)
  writeFileSync(path.join(dir, 'x.txt'), 'x')
  removeSandbox(dir)
  expect(existsSync(dir)).toBe(false)
  expect(() => removeSandbox(dir)).not.toThrow()
})
