import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, findTranscript, lastEntry, REPLIES, transcriptWriter, workLines } from '../fixtures/claude-lines.mjs'

// Question and finished toasts and Windows notifications (T07.10) on the `default` store: two fixtures already wait
// (t-waiting, t-needs-input); fx-working is a background session in Playground, fx-finished a v1 desktop conversation that loads as an app session (nothing follows it).
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(90_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const claudeHome = () => /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim()

/** Appends lines to a fixture transcript as Claude would. */
function append(id: string, make: (w: ReturnType<typeof transcriptWriter>, cwd: string) => ReturnType<typeof workLines>) {
  const file = findTranscript(claudeHome(), id)!
  const last = lastEntry(file)!
  const w = transcriptWriter({ sessionId: last.sessionId!, cwd: last.cwd as string, entrypoint: last.entrypoint as 'sdk-cli', parentUuid: last.uuid })
  appendLines(file, make(w, last.cwd as string))
}
// A background run asks with the [NEEDS INPUT] marker (R-CL-22); a plain question ends it as finished.
const ask = () => append('fx-working', (w) => [w.text(REPLIES['needs-input'])])

/**
 * Records what the page asks of the Notification API instead of showing a real one, and answers `permission` as given:
 * headless Chromium reports 'denied' for `Notification.permission` even after the context granted it.
 */
async function spyOnNotifications(context: BrowserContext, permission: NotificationPermission) {
  await context.addInitScript((granted) => {
    const log: { shown: { title: string; body?: string }[]; asked: number } = { shown: [], asked: 0 }
    ;(window as unknown as { __notes: typeof log }).__notes = log
    const Real = window.Notification
    class Spy {
      static get permission() {
        return granted
      }
      static requestPermission() {
        log.asked++
        return Real.requestPermission()
      }
      onclick: (() => void) | null = null
      constructor(title: string, options?: NotificationOptions) {
        log.shown.push({ title, body: options?.body })
      }
      close() {}
    }
    Object.defineProperty(window, 'Notification', { value: Spy, configurable: true })
  }, permission)
}
/** Turns the Notifications switch On, as Juan does in Settings (T18.05: the stored switch decides, not the permission). */
async function switchOn() {
  const reply = await fetch(`${run.url}/api/commands`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'settings.patch', payload: { set: { notifications: 'on' } }, expect: { notifications: null } }) })
  expect(reply.ok).toBe(true)
}
const notes = (page: Page) => page.evaluate(() => (window as unknown as { __notes: { shown: { title: string; body?: string }[]; asked: number } }).__notes)

test('T07.10 a question while Juan is on another page shows one merged toast, not one per poll (AC 1, 2)', async ({ page }) => {
  await page.goto(`${run.url}/general`)
  await expect(page.getByRole('heading', { name: 'General tasks', level: 1 })).toBeVisible()
  ask()
  const toast = page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })
  await expect(toast).toBeVisible({ timeout: 15_000 })
  await expect(toast.getByRole('button', { name: 'Respond' })).toBeVisible()
  // Several polls later it is still the same one toast.
  await page.waitForTimeout(7_000)
  await expect(page.getByRole('alert')).toHaveCount(1)
  await toast.getByRole('button', { name: 'Respond' }).click()
  await expect(page).toHaveURL(/\/#waiting$/)
})

test('T07.10 with the permission granted and two tabs open, one Windows notification shows per question (AC 1, 3)', async ({ context, page }) => {
  await context.grantPermissions(['notifications'], { origin: run.url })
  await spyOnNotifications(context, 'granted')
  await switchOn()
  const other = await context.newPage()
  await page.goto(`${run.url}/general`)
  await other.goto(`${run.url}/`)
  await expect(page.getByRole('heading', { name: 'General tasks', level: 1 })).toBeVisible()
  await expect(other.getByRole('heading', { level: 1 })).toBeVisible()
  ask()
  await expect(page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(1_500)
  const all = [...(await notes(page)).shown, ...(await notes(other)).shown]
  expect(all).toEqual([{ title: 'Claude needs an answer', body: 'Wire calendar refresh · Playground' }])
})

test('T18.05 with the permission granted but the switch Off, a question raises the toast and no notification (negative)', async ({ context, page }) => {
  await context.grantPermissions(['notifications'], { origin: run.url })
  await spyOnNotifications(context, 'granted')
  await page.goto(`${run.url}/general`)
  await expect(page.getByRole('heading', { name: 'General tasks', level: 1 })).toBeVisible()
  ask()
  await expect(page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(1_500)
  expect((await notes(page)).shown).toEqual([])
})

test('T07.10 without a permission no prompt is asked on its own (AC 4, negative)', async ({ page }) => {
  await spyOnNotifications(page.context(), 'default')
  await page.goto(`${run.url}/`)
  for (const path of ['/general', '/due', '/weekly', '/projects/p-playground']) {
    await page.goto(`${run.url}${path}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  ask()
  await expect(page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })).toBeVisible({ timeout: 15_000 })
  const seen = await notes(page)
  expect(seen.asked).toBe(0)
  expect(seen.shown).toEqual([])
})

test('T07.10 when Claude finishes a task a toast offers Open, which opens the drawer (AC 5)', async ({ page }) => {
  await page.goto(`${run.url}/general`)
  await expect(page.getByRole('heading', { name: 'General tasks', level: 1 })).toBeVisible()
  // The background session fx-working finishes: In review.
  append('fx-working', (w) => [w.text(REPLIES.finish)])
  const toast = page.getByRole('status').filter({ hasText: 'Claude finished “Wire calendar refresh”. It is ready for review.' })
  await expect(toast).toBeVisible({ timeout: 20_000 })
  await toast.getByRole('button', { name: 'Open' }).click()
  await expect(page.getByRole('dialog', { name: 'Wire calendar refresh', exact: true })).toBeVisible()
})
