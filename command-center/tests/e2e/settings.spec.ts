import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The Settings page (T12.01) on the `default` store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

// Every test starts its own server, and a test that restarts it starts two: under load each start and its cold first page load take seconds (the 30 s default ended T15.02).
test.beforeEach(() => {
  test.setTimeout(120_000)
})

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

/**
 * `Notification.permission` as given (headless Chromium reports 'denied' whatever the context granted); asks are counted,
 * and an ask answers `answer`, which then is the permission.
 */
async function spyOnNotifications(context: BrowserContext, permission: NotificationPermission, answer: NotificationPermission = permission) {
  await context.addInitScript(
    ([initial, reply]) => {
      const log = { asked: 0 }
      ;(window as unknown as { __asked: typeof log }).__asked = log
      let current = initial
      class Spy {
        static get permission() {
          return current
        }
        static async requestPermission() {
          log.asked++
          current = reply!
          return current
        }
      }
      Object.defineProperty(window, 'Notification', { value: Spy, configurable: true })
    },
    [permission, answer] as const,
  )
}
const asked = (page: Page) => page.evaluate(() => (window as unknown as { __asked: { asked: number } }).__asked.asked)

test('T12.01 the Settings item opens the page and is active (AC 1)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/`)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Settings/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Settings/ })).toHaveAttribute('aria-current', 'page')
  for (const name of ['Machine', 'Claude', 'Claude model', 'Appearance']) await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
  await expect(page.getByText(`Saved on this computer in ${dataFolder()}.`)).toBeVisible()
})

test('T18.03 no desktop row: Machine has no Claude desktop app line and no "not installed", and no Open in Claude choice (AC 3, negative; BUG-077)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings#machine`)
  const machine = page.getByRole('region', { name: 'Machine' })
  await expect(machine).toContainText('Claude CLI home')
  await expect(machine).not.toContainText(/desktop app|not installed/i)
  await expect(page.getByRole('radiogroup', { name: /Open in Claude/ })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: /desktop app/i })).toHaveCount(0)
})

test('T12.01 with the CLI missing, the sidebar status line lands on Machine and the row says where it looked (AC 2)', async ({ page }) => {
  run = await startFixtureServer('default', undefined, { CC_FIXTURE_CLAUDE_BIN: 'C:/nope/nothing/claude.exe' })
  await page.goto(`${run.url}/`)
  await page.getByRole('link', { name: 'Claude CLI not found' }).click()
  await expect(page).toHaveURL(/\/settings#machine$/)
  const machine = page.getByRole('region', { name: 'Machine' })
  await expect(machine).toBeFocused()
  await expect(page.getByRole('alert').filter({ hasText: 'Claude CLI not found.' })).toBeVisible()
  const row = machine.locator('dt', { hasText: 'Claude CLI' }).first().locator('xpath=..')
  await expect(row).toContainText('Not found')
  await expect(row).toContainText('No file at')
})

test('T15.02 Machine shows the CLI version line, and the update line when it is too old (AC 6)', async ({ page }) => {
  run = await startFixtureServer('default', undefined, { CC_STUB_VERSION: '2.1.1' })
  await page.goto(`${run.url}/settings#machine`)
  const machine = page.getByRole('region', { name: 'Machine' })
  await machine.getByRole('button', { name: 'Check again' }).click()
  await expect(machine).toContainText('Claude Code 2.1.1 is older than this app needs (2.1.318). Update Claude Code.')
  await run.stop()
  run = await startFixtureServer('default', undefined, { CC_STUB_VERSION: '2.1.400' })
  await page.goto(`${run.url}/settings#machine`)
  await machine.getByRole('button', { name: 'Check again' }).click()
  await expect(machine).toContainText('Claude Code 2.1.400')
  await expect(machine).not.toContainText('older than this app needs')
})

test('T15.02 with the CLI missing Machine shows no version line, only the not found row (AC 6)', async ({ page }) => {
  run = await startFixtureServer('default', undefined, { CC_FIXTURE_CLAUDE_BIN: 'C:/nope/nothing/claude.exe' })
  await page.goto(`${run.url}/settings#machine`)
  const machine = page.getByRole('region', { name: 'Machine' })
  await expect(machine).toContainText('No file at')
  await expect(machine).not.toContainText('Claude Code version')
})

test('T18.04 no terminal choice: Settings has no Terminal field, no Opening things card and no Terminal row in Machine (AC 2, negative)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings`)
  await expect(page.getByRole('heading', { level: 2, name: 'Claude model' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Terminal' })).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2, name: 'Opening things' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Machine' })).not.toContainText(/Terminal|Command Prompt/)
  expect((await run.state()).settings).not.toHaveProperty('terminal')
})

test('T12.01 picking Sonnet saves with a Saved caption, no toast, and survives a reload (AC 4)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings`)
  const card = page.getByRole('region', { name: 'Claude model' })
  await card.getByRole('combobox', { name: 'Model' }).selectOption('sonnet')
  await expect(card.getByRole('status')).toHaveText('Saved')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await run.state()).settings.assistantModel).toBe('sonnet')
  await expect(card.getByRole('status')).toHaveText('', { timeout: 5_000 })
  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveValue('sonnet')
})

test('T12.01 the theme applies at once and no git, gh, branch or pull request setting appears (AC 5, negative)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings`)
  await page.getByRole('radio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  expect(await page.getByRole('main').innerText()).not.toMatch(/\bgit\b|\bgh\b|branch|pull request/i)
})

test('T18.05 Notifications is Off by default, with the C-SET-7 caption; in a browser turning it On asks once, saves On and keeps it after a reload (AC 3, 3a)', async ({ page }) => {
  run = await startFixtureServer('default')
  await spyOnNotifications(page.context(), 'default', 'granted')
  await page.goto(`${run.url}/settings`)
  const group = page.getByRole('radiogroup', { name: 'Notifications' })
  await expect(group.getByRole('radio', { name: 'Off' })).toBeChecked()
  await expect(group).toHaveAccessibleDescription('Shown while Command Center is running (on a Mac, also with its window closed). After you quit it, nothing is shown; you see what happened when you open it again.')
  expect(await asked(page)).toBe(0)
  await group.getByRole('radio', { name: 'On' }).click()
  await expect.poll(async () => (await run.state()).settings.notifications).toBe('on')
  expect(await asked(page)).toBe(1)
  await page.reload()
  await expect(group.getByRole('radio', { name: 'On' })).toBeChecked()
  await group.getByRole('radio', { name: 'Off' }).click()
  await expect.poll(async () => (await run.state()).settings.notifications).toBe('off')
  // The reload gave the page a new spy: turning it Off asks nothing.
  expect(await asked(page)).toBe(0)
})

test('T18.05 a browser that refuses leaves Notifications Off and shows the fix; granting it later clears the text (AC 3)', async ({ page }) => {
  run = await startFixtureServer('default')
  await spyOnNotifications(page.context(), 'denied')
  await page.goto(`${run.url}/settings`)
  const blocked = page.getByText("Blocked in the browser's site settings. Allow notifications for this site there, then come back.")
  await expect(blocked).toBeVisible()
  await page.getByRole('radio', { name: 'On' }).click()
  await expect(page.getByRole('radio', { name: 'Off' })).toBeChecked()
  expect((await run.state()).settings.notifications).toBeUndefined()
  await page.evaluate(() => {
    Object.defineProperty(window.Notification, 'permission', { get: () => 'granted', configurable: true })
    window.dispatchEvent(new Event('focus'))
  })
  await expect(blocked).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1280, 360]) {
    test(`T18.05 a11y /settings with the Auto project and Notifications On in ${colorScheme} at ${width} px has no axe violations (AC 7)`, async ({ page }) => {
      run = await startFixtureServer('default')
      const project = (await run.state()).projects.find((p) => p.id === 'p-playground')!
      const patch = (data: object) => page.request.post(`${run.url}/api/commands`, { headers: { Origin: run.url }, data })
      expect((await patch({ type: 'project.patch', payload: { id: project.id, set: { allowCommands: true } }, expect: { allowCommands: false } })).ok()).toBe(true)
      expect((await patch({ type: 'settings.patch', payload: { set: { notifications: 'on' } }, expect: { notifications: null } })).ok()).toBe(true)
      await page.setViewportSize({ width, height: 900 })
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/settings`))
      await expect(page.getByText('Projects set to Auto: Playground.')).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    })
  }
}

/** The server's data folder, as the fixture script prints it. */
const dataFolder = () => /Data folder \(CC_DATA\)\s+(.+)/.exec(run.out())![1].trim().split('  (')[0]

test('T12.06 the cost line sums the fixture log, skips the bad line and the old call, and goes when the log does (AC 1, 2, 3)', async ({ page }) => {
  run = await startFixtureServer('default')
  const logs = path.join(dataFolder(), 'logs')
  mkdirSync(logs, { recursive: true })
  copyFileSync(path.resolve(import.meta.dirname, '../fixtures/claude-calls.jsonl'), path.join(logs, 'claude-calls.jsonl'))
  await page.goto(`${run.url}/settings`)
  const line = page.getByText(/^Last 7 days:/)
  await expect(line).toHaveText('Last 7 days: $1.42 across 6 calls · Assistant 2 · command bar 1 · calendar 2 · conversation 1.')
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveAccessibleDescription(/Last 7 days: \$1\.42 across 6 calls/)
  await expect(page.getByRole('alert')).toHaveCount(0)
  rmSync(logs, { recursive: true, force: true })
  await page.reload()
  await expect(page.getByText('No Claude calls in the last 7 days.')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Model' })).toHaveAccessibleDescription(/No Claude calls in the last 7 days\.$/)
})

test('T13.08 sidebar CLI line pressed twice focuses Machine (AC 3)', async ({ page }) => {
  run = await startFixtureServer('default', undefined, { CC_FIXTURE_CLAUDE_BIN: 'C:/nope/nothing/claude.exe' })
  await page.goto(`${run.url}/`)
  const link = page.getByRole('link', { name: 'Claude CLI not found' })
  await link.click()
  await expect(page).toHaveURL(/\/settings#machine$/)
  const machine = page.getByRole('region', { name: 'Machine' })
  await expect(machine).toBeFocused()
  await page.getByRole('radio', { name: 'Dark' }).focus()
  await expect(machine).not.toBeFocused()
  await link.click()
  await expect(machine).toBeFocused()
  await expect(page.locator('#cc-main')).not.toBeFocused()
})

test('T20.02 Machine shows the helper row: since when, sessions working, process, log and Copy path (AC 7)', async ({ page, context }) => {
  run = await startFixtureServer('default')
  const post = (route: string, body: object) => fetch(`${run.url}${route}`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const start = async (owner: object, prompt?: string) => {
    const res = await post('/api/sessions', { owner, ...(prompt && { prompt }) })
    expect(res.status, await res.clone().text()).toBe(201)
    return ((await res.json()) as { sessionId: string }).sessionId
  }
  // Two sessions working or waiting on Juan, plus t-waiting (a v1 desktop question that loads as a waiting app session, T18.03), and one that finished its turn: only those three count.
  await start({ kind: 'task', taskId: 't-login-copy' }, 'Fix the copy #scenario:slow')
  await start({ kind: 'project', projectId: 'p-playground' }, 'Run the tests #scenario:permission')
  await start({ kind: 'project', projectId: 'p-playground' })
  await expect
    .poll(async () => (await run.state()).sessions.filter((s) => s.state === 'working' || s.state === 'waiting').length)
    .toBe(3)

  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`${run.url}/settings#machine`)
  const helper = page.getByRole('region', { name: 'Machine' }).locator('dt', { hasText: 'Background helper' }).locator('xpath=..')
  await expect(helper).toContainText(/Running since \d\d:\d\d · 3 Claude sessions working/)
  await expect(helper).toContainText(/Process \d+ · Log: .*host\.log/)
  await helper.getByRole('button', { name: 'Copy path' }).click()
  await expect(page.getByText('Copied path')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/host\.log$/)
})
