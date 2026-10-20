import { expect, test } from 'vitest'

test('the node project runs without a DOM', () => {
  expect('document' in globalThis).toBe(false)
  expect(process.versions.node).toBeTruthy()
})
