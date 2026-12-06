import { expect, test, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.14: Home's Waiting for you and Claude is working on with sessions that have no task, on the fake SDK. The default store already has
// two waiting tasks in active projects (and one in the archived Old Site), so the header starts at 2.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(90_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

type Owner = { kind: 'task'; taskId: string } | { kind: 'project'; projectId: string } | { kind: 'general' }

async function start(owner: Owner, prompt: string) {
  const made = await fetch(`${run.url}/api/sessions`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ owner, prompt }) })
  expect(made.status).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}

const waitingPanel = (page: Page) => page.getByRole('region', { name: 'Waiting for you' })
const tile = (page: Page) => page.locator('.cc-stat').filter({ hasText: 'Waiting for you' })

/** A task session asking for a permission and a project session asking a question: the mixed Home of AC 1. The third waiting session is t-waiting, a v1 desktop question that loads as one (T18.03). */
async function mixed() {
  const task = await start({ kind: 'task', taskId: 't-login-copy' }, 'Run the tests #scenario:permission')
  const project = await start({ kind: 'project', projectId: 'p-playground' }, 'Ask me #scenario:question')
  await expect.poll(async () => (await run.state()).sessions.filter((s) => s.state === 'waiting').length).toBe(3)
  return { task, project }
}

test('T16.14 mixed rows, counts, Respond opens the oldest card (AC 1, AC 3)', async ({ page }) => {
  const { project } = await mixed()
  await page.goto(`${run.url}/`)
  // Two waiting tasks, the task whose session asks, and the project session: 4. The tile counts the three tasks.
  await expect(page.getByText('Claude is waiting for you in 4 sessions')).toBeVisible()
  await expect(waitingPanel(page).locator('.cc-panel__aside')).toHaveText('4 waiting')
  await expect(waitingPanel(page).getByRole('listitem')).toHaveCount(4)
  await expect(tile(page)).toContainText('03')

  const task = waitingPanel(page).getByRole('listitem').filter({ hasText: 'Fix login copy' })
  await expect(task.getByText('Permission', { exact: true })).toBeVisible()
  const row = waitingPanel(page).getByRole('listitem').filter({ has: page.getByText('Playground · Claude session') })
  await expect(row.getByText('Question', { exact: true })).toBeVisible()

  await row.getByRole('button', { name: /^Respond to / }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/${project}`)
  await expect(page.locator('.cc-session__dock').getByRole('heading', { name: 'Claude has 2 questions' })).toBeFocused()
})

test('T16.14 a waiting general conversation shows the owner line and opens on its card (AC 3)', async ({ page }) => {
  const id = await start({ kind: 'general' }, 'Ask me #scenario:question')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('waiting')
  await page.goto(`${run.url}/`)
  const row = waitingPanel(page).getByRole('listitem').filter({ has: page.getByText('General conversation') })
  await expect(row.getByText('Question', { exact: true })).toBeVisible()
  await row.getByRole('button', { name: /^Respond to / }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/${id}`)
})

test('T16.14 a working project session is listed in Claude is working on and opens its page', async ({ page }) => {
  const id = await start({ kind: 'project', projectId: 'p-playground' }, 'Wait a while #scenario:slow')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('working')
  await page.goto(`${run.url}/`)
  const working = page.getByRole('region', { name: 'Claude is working on' })
  await working.getByRole('link', { name: /Playground · working/ }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/${id}`)
})

test('T16.14 a session of an archived project is not on Home and not counted (AC 5, negative)', async ({ page }) => {
  const id = await start({ kind: 'project', projectId: 'p-dashboards' }, 'Ask me #scenario:question')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('waiting')
  await page.goto(`${run.url}/`)
  await expect(page.getByText('Claude is waiting for you in 3 sessions')).toBeVisible()
  await expect(waitingPanel(page).getByText('Dashboards · Claude session')).toBeVisible()

  await page.goto(`${run.url}/projects/p-dashboards`)
  await page.getByRole('button', { name: 'Archive project' }).click()
  await page.getByRole('dialog', { name: 'Archive Dashboards?' }).getByRole('button', { name: 'Archive project' }).click()
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('stopped')
  await page.goto(`${run.url}/`)
  await expect(page.getByText('Claude is waiting for you in 2 sessions')).toBeVisible()
  await expect(waitingPanel(page).getByText('Dashboards · Claude session')).toHaveCount(0)
})

test('T16.14 Home with mixed rows is axe clean, light and dark, 1280 and 360 (AC 7)', async ({ page }) => {
  await mixed()
  const general = await start({ kind: 'general' }, 'Ask me #scenario:question')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === general)?.state).toBe('waiting')
  for (const scheme of ['light', 'dark'] as const) {
    for (const size of [{ width: 1280, height: 900 }, { width: 360, height: 900 }]) {
      await page.setViewportSize(size)
      await readyForAxe(page, scheme, () => page.goto(`${run.url}/`))
      await expect(waitingPanel(page).getByRole('listitem')).toHaveCount(5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    }
  }
})
