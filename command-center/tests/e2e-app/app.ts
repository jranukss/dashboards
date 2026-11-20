/** Starts and stops a launched app around each test of the spec that calls it (T14.03). */
import { test } from '@playwright/test'
import type { StoreName } from '../fixtures/stores.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'

/** Call at the top of a spec; the returned function gives the current test's app. `stop()` failing (a process left behind) fails the test. */
export function appUnderTest(store: StoreName = 'default'): () => App {
  let current: App | undefined
  test.beforeEach(async () => {
    current = await launchApp({ store })
  })
  test.afterEach(async () => {
    const app = current
    current = undefined
    await app?.stop()
  })
  return () => {
    if (!current) throw new Error('No app is running: use it inside a test')
    return current
  }
}
