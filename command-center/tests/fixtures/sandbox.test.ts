import { existsSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, test, vi } from 'vitest'
import { makeSandbox, removeSandbox } from './sandbox.ts'

// rmSync passes through to the real one unless a test says otherwise.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, rmSync: vi.fn(actual.rmSync) }
})

test('makeSandbox creates under test-results/sandbox and removeSandbox deletes it', () => {
  const dir = makeSandbox('T01.11')
  expect(path.relative(path.join(import.meta.dirname, '..', '..', 'test-results', 'sandbox'), dir)).toMatch(/^T01\.11-[^\\/]+$/)
  writeFileSync(path.join(dir, 'x.txt'), 'x')
  removeSandbox(dir)
  expect(existsSync(dir)).toBe(false)
  expect(() => removeSandbox(dir)).not.toThrow()
})

describe('removeSandbox under a lock', () => {
  afterEach(() => vi.restoreAllMocks())

  it('T01.13 retries on EBUSY through rmSync, and warns instead of throwing', () => {
    const busy = Object.assign(new Error('EBUSY: resource busy or locked, rmdir'), { code: 'EBUSY' })
    vi.mocked(rmSync).mockImplementationOnce(() => {
      throw busy
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => removeSandbox('x')).not.toThrow()
    expect(rmSync).toHaveBeenCalledWith('x', { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not remove test folder x'))
  })
})
