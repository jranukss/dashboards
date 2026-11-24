import { describe, expect, it } from 'vitest'
import { APP_VERSION, helperVersion } from './version.ts'

describe('T20.03 helperVersion', () => {
  it('is the app version, unless CC_HOST_VERSION_OVERRIDE says otherwise (tests and QA)', () => {
    expect(helperVersion({})).toBe(APP_VERSION)
    expect(helperVersion({ CC_HOST_VERSION_OVERRIDE: '' })).toBe(APP_VERSION)
    expect(helperVersion({ CC_HOST_VERSION_OVERRIDE: '0.0.1' })).toBe('0.0.1')
  })
})
