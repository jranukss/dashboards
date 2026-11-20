import { query } from '@anthropic-ai/claude-agent-sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeQuery } from '../../../tests/fixtures/fake-sdk.ts'
import { loadQuery } from './query.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadQuery', () => {
  it('T15.03 CC_FAKE_SDK picks the fake; default picks the SDK', async () => {
    expect(await loadQuery({ CC_FAKE_SDK: '1' })).toBe(fakeQuery)
    expect(await loadQuery({})).toBe(query)
    expect(await loadQuery({ CC_FAKE_SDK: '0' })).toBe(query)
  })

  it('T15.03 a build that leaves the fake out never runs it, even with CC_FAKE_SDK=1', async () => {
    vi.stubGlobal('__CC_FAKE_SDK__', false)
    expect(await loadQuery({ CC_FAKE_SDK: '1' })).toBe(query)
  })
})
