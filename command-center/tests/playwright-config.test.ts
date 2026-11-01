import { expect, test } from 'vitest'
import { e2eWorkers } from './e2e-workers.ts'

test('T01.14 workers come from CC_E2E_WORKERS, falling back on bad values', () => {
  expect(e2eWorkers('2')).toBe(2)
  expect(e2eWorkers('4')).toBe(4)
  for (const bad of [undefined, '', 'abc', '0', '-1', '1.5', 'NaN', 'Infinity', ' ']) {
    expect(e2eWorkers(bad), String(bad)).toBeUndefined()
  }
})
