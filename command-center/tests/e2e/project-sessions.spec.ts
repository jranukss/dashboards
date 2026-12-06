import { expect, test, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.05: the project's Claude sessions tab and New session, on the fake SDK (`#scenario:<name>` ends a message). Each test has its own
// server: each one makes sessions, and the tab counts what waits.

let run: Awaited<ReturnType<typeof startFixtureServer>>
const origin = () => ({ origin: run.url })

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run.stop()
})

const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const card = (page: Page) => page.getByRole('region', { name: 'Claude sessions' })
const newSession = (page: Page) => page.getByRole('button', { name: 'New session' })
const sessionsOf = async (projectId: string) => (await run.state()).sessions.filter((s) => s.owner.kind === 'project' && s.owner.projectId === projectId)

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

test('T16.05 New session, first message lists it (AC 1, AC 1a)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/sessions`)
  await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link')).toHaveText([/^Board/, 'Context', 'Claude sessions'])
  await expect(card(page).getByRole('link')).toHaveCount(1)
  await newSession(page).click()
  await expect(page).toHaveURL(/\/sessions\/new\?project=p-playground$/)
  await expect(page.getByRole('heading', { level: 1, name: 'New session' })).toBeVisible()
  await expect(box(page)).toBeFocused()

  // The session page shows its header at once: no "isn't here" state is ever on screen between the create and the page.
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { __gone: string[] }).__gone = seen
    new MutationObserver(() => {
      if (document.body.textContent?.includes("That session isn't here any more")) seen.push('not-found')
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await say(page, 'What does this folder do?')
  await expect(page).toHaveURL(/\/sessions\/[^/?]+$/)
  await expect(page.getByRole('heading', { level: 1, name: 'What does this folder do?' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __gone: string[] }).__gone)).toEqual([])
  await expect(box(page)).toBeFocused()

  const made = (await sessionsOf('p-playground')).find((s) => s.title === 'What does this folder do?')
  expect(made?.cwd).toMatch(/Fixture Playground Project$/)

  // Back lands on the tab, not on the empty page, with the session first.
  await page.goBack()
  await expect(page).toHaveURL(/\/projects\/p-playground\/sessions$/)
  const first = card(page).getByRole('link').first()
  await expect(first).toContainText('What does this folder do?')
  await expect(card(page).getByRole('link')).toHaveCount(2)
})

test('T16.05 left empty lists nothing (AC 2, negative)', async ({ page }) => {
  const before = (await run.state()).sessions.length
  const posts: string[] = []
  page.on('request', (made) => made.method() === 'POST' && new URL(made.url()).pathname === '/api/sessions' && posts.push(made.url()))
  await page.goto(`${run.url}/projects/p-playground/sessions`)
  await newSession(page).click()
  await expect(box(page)).toBeFocused()
  await page.goBack()
  await expect(page).toHaveURL(/\/projects\/p-playground\/sessions$/)
  await expect(card(page).getByRole('link')).toHaveCount(1)
  expect(posts).toEqual([])
  expect((await run.state()).sessions).toHaveLength(before)
})

test('T16.05 tab count and name; a waiting session is first and changes no board count (AC 3, AC 6)', async ({ page, request }) => {
  await page.goto(`${run.url}/projects/p-playground`)
  const tab = page.getByRole('navigation', { name: 'Project sections' })
  await expect(tab.getByRole('link', { name: 'Claude sessions' })).toBeVisible()
  await expect(tab.locator('.cc-tab__count')).toHaveCount(1)
  const board = await tab.getByRole('link', { name: /^Board/ }).textContent()
  // The helper line (T20.07) counts working and waiting sessions, so it is left out of the board-count comparison.
  const sidebarText = async () => ((await page.getByRole('navigation', { name: 'Main' }).textContent()) ?? '').replace(/Background helper: \d+ working/, '')
  const sidebar = await sidebarText()

  for (const text of ['One #scenario:permission', 'Two #scenario:permission']) {
    const made = await request.post(`${run.url}/api/sessions`, { headers: origin(), data: { owner: { kind: 'project', projectId: 'p-playground' }, prompt: text } })
    expect(made.status()).toBe(201)
  }
  await expect(tab.getByRole('link', { name: 'Claude sessions 2 waiting for you' })).toBeVisible()
  expect(await tab.getByRole('link', { name: /^Board/ }).textContent()).toBe(board)
  expect(await sidebarText()).toBe(sidebar)

  await page.goto(`${run.url}/projects/p-playground/sessions`)
  await expect(card(page).getByRole('link').first()).toContainText('Waiting for you')
  await expect(card(page).getByRole('link').nth(1)).toContainText('Waiting for you')
  await expect(card(page).getByRole('link').nth(2)).toContainText('Explore the calendar module')
  await expect(page.locator('p', { hasText: /^2 waiting for you$/ })).toBeVisible()

  // A project with nothing waiting shows no number (negative).
  await page.goto(`${run.url}/projects/p-dashboards/sessions`)
  await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Claude sessions' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Project sections' }).locator('.cc-tab__count')).toHaveCount(1)
})

test('T16.05 a missing folder shows C-START-19 with Change folder and opens nothing (AC 7, negative)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-acme/sessions`)
  await newSession(page).click()
  const alert = page.getByRole('alert').filter({ hasText: "Couldn't start Claude: Acme Portal's folder isn't on this machine any more." })
  await expect(alert.getByRole('button', { name: 'Change folder' })).toBeVisible()
  await expect(page).toHaveURL(/\/projects\/p-acme\/sessions$/)
  await alert.getByRole('button', { name: 'Change folder' }).click()
  await expect(page).toHaveURL(/\/projects\/p-acme\/context$/)
})

test('T16.05 an archived project: no New session, and a row opens read-only (AC 5)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-oldsite/sessions`)
  await expect(card(page).getByRole('link')).toHaveCount(1)
  await expect(newSession(page)).toHaveCount(0)
  await card(page).getByRole('link', { name: /Tidy the footer links/ }).click()
  await expect(page.getByText('This project is archived. Unarchive it to continue.')).toBeVisible()
  await expect(box(page)).toBeDisabled()
})

test('T16.05 show older after 20 (AC 4)', async ({ page, request }) => {
  const existing = (await sessionsOf('p-dashboards')).length
  for (let i = 0; i < 25 - existing; i++) {
    const made = await request.post(`${run.url}/api/sessions`, { headers: origin(), data: { owner: { kind: 'project', projectId: 'p-dashboards' }, title: `Session ${i + 1}` } })
    expect(made.status()).toBe(201)
  }
  await page.goto(`${run.url}/projects/p-dashboards/sessions`)
  await expect(card(page).getByRole('link')).toHaveCount(20)
  await page.getByRole('button', { name: 'Show older (5)' }).click()
  await expect(card(page).getByRole('link')).toHaveCount(25)
})

test('T16.05 command bar "new session in Playground" opens the empty page (AC 8)', async ({ page }) => {
  await page.goto(`${run.url}/`)
  await page.keyboard.press('Control+k')
  const field = page.getByLabel('Tell Claude what to do')
  await field.fill(`new session in Playground #reply:${JSON.stringify({ action: 'new_session', projectId: 'p-playground' })}`)
  await field.press('Enter')
  const bar = page.getByRole('dialog', { name: 'Command bar' })
  await expect(bar.getByText('Claude understood')).toBeVisible()
  await expect(bar.getByText('Playground')).toBeVisible()
  await field.press('Enter')
  await expect(page).toHaveURL(/\/sessions\/new\?project=p-playground$/)
  await expect(page.getByRole('heading', { level: 1, name: 'New session' })).toBeVisible()
  await expect(box(page)).toBeFocused()
  expect((await run.state()).sessions.filter((s) => s.title === 'New session')).toHaveLength(0)
})

test('T16.05 keyboard: tabs, New session and each row in order (AC 9)', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground/sessions`)
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Claude sessions' }).focus()
  await page.keyboard.press('Tab')
  await expect(newSession(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(card(page).getByRole('link').first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sessions\/s-play-1$/)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.05 axe is clean on the tab, its empty state and the empty page in ${colorScheme}`, async ({ page, request }) => {
    await request.post(`${run.url}/api/sessions`, { headers: origin(), data: { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Ask #scenario:permission' } })
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/projects/p-playground/sessions`))
    await expect(card(page).getByRole('link')).toHaveCount(2)
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/projects/p-dashboards/sessions`))
    await expect(page.getByRole('heading', { name: 'No Claude sessions in this project yet.' })).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/sessions/new?project=p-playground`))
    await expect(box(page)).toBeFocused()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}
