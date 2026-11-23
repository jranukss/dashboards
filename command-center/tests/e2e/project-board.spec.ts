import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` fixture store (R-Q-3): Playground has 10 open tasks, Dashboards has a CLAUDE.md, Acme Portal has no tasks and a missing folder.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = run.url
})

test.afterAll(async () => {
  await run.stop()
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })

test('T05.02 status bar and summary agree with the Board tab and the sidebar', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toBeVisible()
  const bar = page.getByRole('img', { name: '4 pending, 1 in progress, 2 waiting for you, 3 in review, 1 done' })
  await expect(bar).toBeVisible()
  await expect(bar.locator('.cc-bar__seg')).toHaveCount(5)
  // Waiting is named first when above 0.
  await expect(page.getByText('2 waiting on you · 1 in progress · 3 in review', { exact: true })).toBeVisible()
  const tab = page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Board 10 open tasks' })
  await expect(tab).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Playground 10 open tasks' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(/Home\s*Projects/)
  await expect(page.locator('.cc-head__path')).toHaveAttribute('title', /Fixture Playground Project$/)
})

test('T05.02 the CLAUDE.md tag is named for what it does and goes to the Context tab', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  const create = page.getByRole('link', { name: 'Create CLAUDE.md' })
  await expect(create).toBeVisible()
  await expect(create.locator('svg')).toHaveCount(1)
  await page.evaluate(() => ((window as unknown as { kept: boolean }).kept = true))
  await create.click()
  await expect(page).toHaveURL(/\/projects\/p-playground\/context$/)
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true)

  await page.goto(`${url}/projects/p-dashboards`)
  const open = page.getByRole('link', { name: 'CLAUDE.md, open in Context' })
  await expect(open).toBeVisible()
  await expect(open.locator('svg')).toHaveCount(0)
})

test('T05.02 a project with no tasks shows five lanes at 00 and one Add task, inside Pending', async ({ page }) => {
  await page.goto(`${url}/projects/p-acme`)
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Portal' })).toBeVisible()
  await expect(page.getByRole('region', { name: /, 0 tasks$/ })).toHaveCount(5)
  await expect(page.locator('.cc-lane__count')).toHaveText(['00', '00', '00', '00', '00'])
  const board = page.locator('.cc-board')
  await expect(board.getByRole('button', { name: /^Add task/ })).toHaveCount(1)
  await expect(lane(page, /^Pending/).getByRole('button', { name: 'Add task' })).toBeVisible()
  await expect(lane(page, /^Pending/).getByRole('heading', { name: 'No tasks in Acme Portal yet' })).toBeVisible()
  // The lane's own Add row is the one that is hidden.
  await expect(board.locator('.cc-lane__add')).toHaveCount(0)
})

test('T05.02 a task done 8 days ago stays out of the Done lane and the status bar until Show older is pressed', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  const done = lane(page, /^Done/)
  await expect(done.getByText('Draft the release notes')).toBeVisible()
  await expect(done.getByText('Set up the shared calendar')).toHaveCount(0)
  const older = done.getByRole('button', { name: 'Show older (1)' })
  await expect(older).toHaveAttribute('aria-expanded', 'false')
  await older.click()
  await expect(done.getByText('Set up the shared calendar')).toBeVisible()
  await expect(done.getByRole('button', { name: 'Hide older (1)' })).toHaveAttribute('aria-expanded', 'true')
  // The bar counts the last 7 days only, shown or not.
  await expect(page.getByRole('img', { name: /, 1 done$/ })).toBeVisible()
})

test('T05.02 a missing folder shows the warning with Change folder, which goes to Context', async ({ page }) => {
  await page.goto(`${url}/projects/p-acme`)
  const banner = page.getByRole('alert').filter({ hasText: "This project's folder isn't on this machine any more:" })
  await expect(banner).toContainText(/Fixture Acme Portal\./)
  await banner.getByRole('button', { name: 'Change folder' }).click()
  await expect(page).toHaveURL(/\/projects\/p-acme\/context$/)

  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Create CLAUDE.md' })).toBeVisible()
  await expect(page.getByText("This project's folder isn't on this machine any more")).toHaveCount(0)
})

test('T05.02 the header has no Run task with Claude button and no branch, remote or pull request text', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toBeVisible()
  const header = page.locator('.cc-head')
  await expect(header.getByRole('button', { name: 'Add task' })).toBeVisible()
  await expect(header.getByRole('button', { name: 'Archive project' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Run task/i })).toHaveCount(0)
  expect(await header.innerText()).not.toMatch(/branch|remote|pull request|worktree/i)
})

test('T05.02 card due dates read Tomorrow and N d late', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  const pending = lane(page, /^Pending/)
  await expect(pending.locator('.cc-task', { hasText: 'Renew the staging certificate' }).locator('.cc-task__due--late')).toContainText('1 d late')
  await expect(pending.locator('.cc-task', { hasText: 'Write onboarding checklist' }).locator('.cc-task__due')).toHaveText('Tomorrow')
  await expect(pending.locator('.cc-task', { hasText: 'Reconcile the quarterly' }).locator('.cc-task__due')).toHaveCount(0)
})

test('T05.02 while the state loads the lanes show skeleton cards and no counts', async ({ page }) => {
  await page.route('**/api/state', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.locator('.cc-task--loading').first()).toBeVisible()
  await expect(page.locator('.cc-lane__count')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Pending, loading' })).toBeVisible()
  await expect(page.getByRole('img', { name: /pending/ })).toHaveCount(0)
  await expect(page.getByText('Fix login copy')).toBeVisible()
  await expect(page.locator('.cc-lane__count').first()).toBeVisible()
})

test('T03.17 Tab goes crumb, Add task, Archive project, the CLAUDE.md link, then the Board tab', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByText('Fix login copy')).toBeVisible()
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Home' }).focus()
  const next = async (name: RegExp | string, role: 'button' | 'link') => {
    await page.keyboard.press('Tab')
    await expect(page.getByRole(role, { name }).and(page.locator(':focus'))).toBeVisible()
  }
  await next('Add task', 'button')
  await next('Archive project', 'button')
  await next(/CLAUDE\.md/, 'link')
  await next(/^Board/, 'link')
})

test('T16.20 renaming a session causes no board mutation (BUG-101)', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.locator('.cc-task__grip').first()).toBeVisible()
  await page.evaluate(() => {
    const w = window as unknown as { records: MutationRecord[] }
    w.records = []
    new MutationObserver((list) => w.records.push(...list)).observe(document.body, { attributes: true, subtree: true, childList: true, characterData: true })
  })
  const status = await page.evaluate(
    async () => (await fetch('/api/sessions/s-acme-1', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Renamed in T16.20' }) })).status,
  )
  expect(status).toBe(200)
  await page.waitForTimeout(2000)
  const written = await page.evaluate(() => (window as unknown as { records: MutationRecord[] }).records.map((r) => `${r.type} ${r.attributeName ?? ''} ${(r.target as Element).className ?? ''}`))
  expect(written).toEqual([])
})
