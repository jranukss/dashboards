import { expect, test, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.12: General conversations (free-standing, read-only) on the fake SDK (`#scenario:<name>` ends a message). Each test has its own
// server: each one may make conversations, and the sidebar counts must stay what they were.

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
const card = (page: Page) => page.getByRole('region', { name: 'Conversations' })
const newConversation = (page: Page) => page.getByRole('button', { name: 'New conversation' })
const general = async () => (await run.state()).sessions.filter((s) => s.owner.kind === 'general')
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Main' })

/** The store with no conversations at all. */
async function withNoConversations() {
  await run.stop()
  run = await startFixtureServer('empty')
}

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

test('T16.12 the sidebar item sits under General tasks with no count and opens the page (AC 1)', async ({ page }) => {
  await page.goto(`${run.url}/`)
  const links = await sidebar(page).getByRole('link').evaluateAll((all) => all.map((a) => a.textContent?.trim()))
  const tasks = links.findIndex((text) => text?.startsWith('General tasks'))
  expect(links[tasks + 1]).toBe('General conversations')
  await sidebar(page).getByRole('link', { name: 'General conversations' }).click()
  await expect(page).toHaveURL(/\/conversations$/)
  await expect(page.getByRole('heading', { level: 1, name: 'General conversations' })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: 'General conversations' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText("Claude can read files and search the web here. It can't change anything.")).toBeVisible()
  await expect(card(page).getByRole('link', { name: /Plan the week/ })).toBeVisible()
  await expect(page.getByText('Conversations of general tasks are on their cards.')).toBeVisible()
})

test('T16.12 empty list shows C-SES-15 with New conversation (AC 5)', async ({ page }) => {
  await withNoConversations()
  await page.goto(`${run.url}/conversations`)
  await expect(page.getByRole('heading', { name: 'No general conversations yet.' })).toBeVisible()
  await expect(page.getByText('Start one to ask Claude something without making a task.')).toBeVisible()
  await expect(newConversation(page)).toHaveCount(1)
})

test('T16.12 New conversation opens an empty page with Read-only and the box focused, and nothing listed when left (AC 2, AC 4)', async ({ page }) => {
  const before = (await general()).length
  const posts: string[] = []
  page.on('request', (made) => made.method() === 'POST' && new URL(made.url()).pathname === '/api/sessions' && posts.push(made.url()))
  await page.goto(`${run.url}/conversations`)
  await newConversation(page).click()
  await expect(page).toHaveURL(/\/conversations\/new$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'New conversation' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Session location' }).getByRole('link', { name: 'General conversations' })).toBeVisible()
  await expect(box(page)).toBeFocused()
  await expect(page.getByText('Read-only', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /permission mode/ })).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/conversations$/)
  await expect(card(page).getByRole('link')).toHaveCount(before)
  expect(posts).toEqual([])
  expect(await general()).toHaveLength(before)
})

test('T16.12 the first message opens the conversation with its header at once, read-only tool list sent, no file edited (AC 3, AC 4, AC 4a)', async ({ page }) => {
  await page.goto(`${run.url}/conversations/new`)
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { __gone: string[] }).__gone = seen
    new MutationObserver(() => {
      if (document.body.textContent?.includes("That session isn't here any more")) seen.push('not-found')
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await say(page, 'Edit README #scenario:tools')
  await expect(page).toHaveURL(/\/sessions\/[^/?]+$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Edit README #scenario:tools' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __gone: string[] }).__gone)).toEqual([])
  await expect(page.getByText('Read-only', { exact: true })).toBeVisible()
  const log = page.getByRole('log')
  await expect(log.getByText('Tools available here: Read, Glob, Grep, WebSearch, WebFetch, AskUserQuestion. Nothing was changed.')).toBeVisible({ timeout: 20_000 })
  await expect(log.getByText('The file README.md has been updated.')).toHaveCount(0)

  const made = (await general()).find((s) => s.title.startsWith('Edit README'))
  expect(made).toMatchObject({ readOnly: true })

  // Back lands on the list (the page replaced the empty one in history), newest first among its peers.
  await page.goto(`${run.url}/conversations`)
  await expect(card(page).getByRole('link')).toHaveCount(2)
  await expect(card(page).getByRole('link', { name: /Edit README/ })).toBeVisible()
})

test('T16.12 a conversation working or waiting changes no board, sidebar count or project card (AC 6)', async ({ page, request }) => {
  await page.goto(`${run.url}/`)
  await sidebar(page).getByRole('link', { name: /^Playground \d+ open tasks/ }).waitFor()
  // The helper line counts running sessions (T20.07); the counts are what AC 6 holds still.
  const counts = async () => (await sidebar(page).textContent())?.replace(/Background helper: \d+ working/, '')
  const side = await counts()
  const tabs = async () => {
    await page.goto(`${run.url}/projects/p-playground`)
    return page.getByRole('navigation', { name: 'Project sections' }).textContent()
  }
  const project = await tabs()
  await page.goto(`${run.url}/general`)
  const board = await page.getByRole('main').textContent()
  for (const text of ['One #scenario:slow', 'Two #scenario:permission']) {
    const made = await request.post(`${run.url}/api/sessions`, { headers: origin(), data: { owner: { kind: 'general' }, prompt: text } })
    expect(made.status()).toBe(201)
  }
  await page.goto(`${run.url}/conversations`)
  await expect(card(page).getByRole('link', { name: /Waiting for you/ })).toBeVisible()
  await expect(card(page).getByRole('link')).toHaveCount(3)
  expect(await tabs()).toBe(project)
  await sidebar(page).getByRole('link', { name: /^Playground \d+ open tasks/ }).waitFor()
  expect(await counts()).toBe(side)
  await page.goto(`${run.url}/general`)
  await expect(page.getByRole('heading', { level: 1, name: 'General tasks' })).toBeVisible()
  expect(await page.getByRole('main').textContent()).toBe(board)
})

test('T16.12 keyboard: the sidebar item, New conversation and each row in order (AC 7)', async ({ page }) => {
  await page.goto(`${run.url}/`)
  await sidebar(page).getByRole('link', { name: 'General conversations' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/conversations$/)
  await newConversation(page).focus()
  await page.keyboard.press('Tab')
  await expect(card(page).getByRole('link').first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sessions\/s-general-1$/)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.12 axe is clean on the list and the empty page in ${colorScheme}`, async ({ page }) => {
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/conversations`))
    await expect(card(page).getByRole('link')).toHaveCount(1)
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/conversations/new`))
    await expect(box(page)).toBeFocused()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })

  test(`T16.12 axe is clean on the empty list in ${colorScheme}`, async ({ page }) => {
    await withNoConversations()
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/conversations`))
    await expect(page.getByRole('heading', { name: 'No general conversations yet.' })).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}
