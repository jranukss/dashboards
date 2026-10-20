import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import type { AxeMatchers } from 'vitest-axe'
import * as axeMatchers from 'vitest-axe/matchers'
import { afterEach, expect } from 'vitest'

expect.extend(axeMatchers)
afterEach(cleanup)

declare module 'vitest' {
  interface Matchers<R, T> extends AxeMatchers {}
}
