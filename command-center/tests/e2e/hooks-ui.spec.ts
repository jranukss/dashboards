import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { FIXTURES_DIR } from '../fixtures/sandbox.ts'
import { startFixtureServer } from '../fixture-server.ts'

// Hooks in Settings and the first-run banner (T12.05) on the `default` store, which has no hooks record. The server installs
// the hooks into the fixture Claude home as it starts; `CC_FIXTURE_SETTINGS` puts a settings file there first. Nothing here touches ~/.claude.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(() => test.setTimeout(90_000))
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

/** The fixture Claude home's settings.json, as the server printed its folder at start. */
const settingsFile = () => path.join(/Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1].trim(), 'settings.json')
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
const banner = (page: import('@playwright/test').Page) => page.locator('.cc-banner')

test('T12.05 first-run banner once', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/`)
  const notice = banner(page)
  await expect(notice).toContainText('Command Center added its hooks to Claude Code.')
  await expect(notice).toContainText('Tasks now update the moment Claude starts, stops or asks. Your own hooks were not changed.')
  await expect(notice.getByRole('link', { name: 'Open Settings' })).toBeVisible()
  expect(readFileSync(settingsFile(), 'utf8')).toContain('--command-center-hook')
  await notice.getByRole('button', { name: 'Close' }).click()
  await expect(notice).toHaveCount(0)
  await expect.poll(async () => (await run.state()).meta.hooksNoticeClosed).toBe(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(banner(page)).toHaveCount(0)
})

test('T12.05 Enter on Close keeps keyboard focus on the page, not the body (QA12.05-01)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/`)
  const close = banner(page).getByRole('button', { name: 'Close' })
  await expect(close).toBeVisible()
  await close.focus()
  await page.keyboard.press('Enter')
  await expect(banner(page)).toHaveCount(0)
  await expect(page.locator('#cc-main')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').getByRole('button', { name: 'Add task' })).toBeFocused()
})

test('T12.05 Open Settings goes to the Claude section', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/`)
  await banner(page).getByRole('link', { name: 'Open Settings' }).click()
  await expect(page).toHaveURL(/\/settings#claude$/)
  const section = page.locator('#claude')
  await expect(section).toBeFocused()
  await expect(section.getByRole('heading', { level: 2, name: 'Claude', exact: true })).toBeInViewport()
  await expect(section.getByTestId('hooks-state')).toContainText('Installed in')
})

test('T12.05 Remove hooks confirm: Install hooks and the toast', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings`)
  const state = page.getByTestId('hooks-state')
  await expect(state).toContainText('Installed in')
  await expect(state).toContainText('tasks update the moment Claude starts, stops or asks.')
  await page.getByRole('button', { name: 'Remove hooks' }).click()
  const dialog = page.getByRole('dialog', { name: "Remove Command Center's hooks?" })
  await expect(dialog).toContainText('Your own hooks stay. Tasks then update every 3 seconds.')
  await dialog.getByRole('button', { name: 'Remove hooks' }).click()
  await expect(page.getByText("Removed Command Center's hooks")).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Install hooks' })).toBeVisible()
  await expect(state).toContainText('Not installed')
  expect(readFileSync(settingsFile(), 'utf8')).not.toContain('--command-center-hook')
  await expect(page.locator('#machine')).toContainText('Not installed')

  await page.getByRole('button', { name: 'Install hooks' }).click()
  await expect(page.getByRole('button', { name: 'Remove hooks' })).toBeVisible()
  await expect(state).toContainText('Installed in')
  expect(readFileSync(settingsFile(), 'utf8')).toContain('--command-center-hook')
})

test('T12.05 invalid settings: warning banner and Machine row', async ({ page }) => {
  run = await startFixtureServer('default', undefined, { CC_FIXTURE_SETTINGS: 'invalid' })
  const before = sha(settingsFile())
  await page.goto(`${run.url}/`)
  await expect(banner(page)).toContainText("Couldn't add hooks to Claude Code: its settings file isn't valid JSON. Tasks update every 3 seconds instead.")
  await expect(banner(page).getByRole('link', { name: 'Open Settings' })).toBeVisible()
  await page.goto(`${run.url}/settings`)
  await expect(page.locator('#machine')).toContainText("Can't install: settings file isn't valid JSON")
  await expect(page.getByRole('button', { name: 'Install hooks' })).toBeVisible()
  expect(sha(settingsFile())).toBe(before)
})

for (const name of ['wrong-shape-list', 'wrong-shape-hooks-string', 'wrong-shape-event-string']) {
  test(`T12.05 wrong-shape settings: Machine row and Banner (${name})`, async ({ page }) => {
    run = await startFixtureServer('default', undefined, { CC_FIXTURE_SETTINGS: name })
    const file = settingsFile()
    expect(readFileSync(file, 'utf8')).toBe(readFileSync(path.join(FIXTURES_DIR, 'settings-json', `${name}.json`), 'utf8'))
    const before = sha(file)
    await page.goto(`${run.url}/`)
    await expect(banner(page)).toContainText("Couldn't add hooks to Claude Code: its settings file isn't in the format Claude Code uses. Tasks update every 3 seconds instead.")
    await page.goto(`${run.url}/settings`)
    await expect(page.locator('#machine')).toContainText("Can't install: settings file isn't in the format Claude Code uses")
    await expect(page.getByTestId('hooks-state')).toContainText("Can't install: settings file isn't in the format Claude Code uses")
    expect(await page.locator('body').innerText()).not.toContain("isn't valid JSON")
    expect(sha(file)).toBe(before)
  })
}

test('T12.05 no no-events line without noEventsSince (the line itself is a component test)', async ({ page }) => {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}/settings`)
  const state = page.getByTestId('hooks-state')
  await expect(state).toContainText('Installed in')
  await expect(page.locator('body')).not.toContainText('no events received')
  await expect(page.locator('body')).not.toContainText(/every (claude )?session|all (claude )?sessions/i)
})
