import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// A task whose Claude session runs in the app moves on the board by itself (T15.06) on the `default` store, with the fake
// SDK standing in for Claude (CC_FAKE_SDK=1) and the test-only route standing in for the session routes of T15.07.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(90_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!

async function send(taskId: string, text: string) {
  const res = await fetch(`${run.url}/api/test/session-send`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ taskId, text }) })
  expect(res.status, await res.clone().text()).toBe(200)
}

test('T15.06 a permission request moves the task to Waiting for you with its line, and raises one warning toast (AC 2)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(lane(page, /^Pending/).getByText('Fix login copy')).toBeVisible()
  await send('t-login-copy', 'Fix the copy #scenario:permission')

  const waiting = lane(page, /^Waiting for you/)
  await expect(waiting.getByText('Fix login copy')).toBeVisible()
  await expect(waiting.getByText('Run `npm test`?')).toBeVisible()
  await expect(lane(page, /^Pending/).getByText('Fix login copy')).toHaveCount(0)
  // The default store already has two tasks waiting: the toast counts all three.
  await expect(page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })).toHaveCount(1)
  expect((await taskOf('t-login-copy')).session).toMatchObject({ kind: 'app', question: 'Run `npm test`?' })
})

test('T15.06 a finished turn moves the task to In review with the final message and toasts once (AC 3)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(lane(page, /^Pending/).getByText('Write onboarding checklist')).toBeVisible()
  await send('t-onboarding', 'Write the checklist #scenario:reply')
  const toast = page.getByRole('status').filter({ hasText: 'Claude finished “Write onboarding checklist”. It is ready for review.' })
  await expect(toast).toBeVisible()
  await expect(lane(page, /^In review/).getByText('Write onboarding checklist')).toBeVisible()
  expect((await taskOf('t-onboarding')).session?.finalText).toContain('fake Claude')
})
