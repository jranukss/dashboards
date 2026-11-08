import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// The drawer chat of a general task (T08.02) on the `default` store with the stub claude (ADR-011): Kevin has no conversation,
// Steven has a saved one whose transcript is not on disk. Every test starts its own server, because sending writes to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let sends: string[]

const KEVIN = 'Give Kevin feedback about undocumented Jira tickets'
const REPLY = 'Done. I updated the checklist, added the two missing steps and ran the tests; they pass.'
const STEVEN = 'Help Steven understand the Agent SDK'

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000)
  sends = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/conversations/') && r.url().endsWith('/send')) sends.push(r.postData() ?? '')
  })
})

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

async function start(page: Page, path: string) {
  run = await startFixtureServer('default')
  await page.goto(`${run.url}${path}`)
}

const drawer = (page: Page, name: string) => page.getByRole('dialog', { name })
const composer = (page: Page) => page.getByRole('textbox', { name: 'Message' })
const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!

/** Types `text` in the composer and presses Enter. */
async function say(page: Page, text: string) {
  await composer(page).fill(text)
  await composer(page).press('Enter')
}

test('T08.02 Talk to Claude prefills title and details, and sends nothing', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByLabel('Details').fill('Three tickets have no steps to reproduce.')
  await d.getByLabel('Details').blur()
  await expect.poll(async () => (await taskOf('t-kevin')).details).toBe('Three tickets have no steps to reproduce.')
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await expect(composer(page)).toHaveValue(`${KEVIN}\n\nThree tickets have no steps to reproduce.`)
  // The button is gone: focus is in the composer, not on the body (QA08.02-01).
  await expect(composer(page)).toBeFocused()
  expect(sends).toEqual([])
  expect((await taskOf('t-kevin')).chat).toBeUndefined()
})

test('T08.02 Talk to Claude about this by keyboard leaves focus in the composer, and the copy caption names what Open a copy does', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).focus()
  await page.keyboard.press('Enter')
  await expect(composer(page)).toBeFocused()
  await composer(page).press('Enter')
  await expect(d.getByRole('log').getByText(REPLY)).toBeVisible()
  const copy = d.getByRole('button', { name: 'Open a copy in Claude' })
  await expect(copy).toHaveAccessibleDescription('Claude desktop imports a copy of this conversation.')
  await expect(d.getByText('Claude desktop imports a copy of this conversation.')).toBeVisible()
})

test('T08.02 a reply with the drawer closed shows a toast with Open, which opens the conversation', async ({ page }) => {
  await start(page, '/general')
  // Sent from the page, as another tab would: no drawer is open when the reply arrives.
  await page.evaluate(() => fetch('/api/conversations/t-kevin/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Any tips?' }) }))
  const toast = page.getByRole('status').filter({ hasText: `Claude replied about “${KEVIN}”` })
  await expect(toast).toBeVisible()
  await toast.getByRole('button', { name: 'Open' }).click()
  const d = drawer(page, KEVIN)
  await expect(d).toBeVisible()
  await expect(d.getByRole('log')).toBeFocused()
  await expect(d.getByRole('log').getByText(REPLY)).toBeVisible()
})

test('T08.02 no toast when the reply arrives while the drawer of that task is open', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await composer(page).press('Enter')
  await expect(d.getByRole('log').getByText(REPLY)).toBeVisible()
  await expect(page.getByText(/Claude replied about/)).toHaveCount(0)
})

test('T08.02 with #scenario:error the message shows Not sent · Try again and the text is kept', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  const text = `${KEVIN} #scenario:error`
  await say(page, text)
  const log = d.getByRole('log')
  await expect(log.getByText(/Not sent/)).toBeVisible()
  await expect(log.getByText(text)).toBeVisible()
  await expect(d.getByRole('button', { name: 'Try again' })).toBeVisible()
  expect((await taskOf('t-kevin')).chat?.messages.some((m) => m.text === text && m.failed)).toBe(true)
})

test('T08.02 the card shows the Claude tag and Open conversation, which opens the drawer at the conversation', async ({ page }) => {
  await start(page, '/general')
  const card = page.locator('.cc-task', { hasText: STEVEN })
  await expect(card.getByText('Claude', { exact: true })).toBeVisible()
  await expect(page.locator('.cc-task', { hasText: KEVIN }).getByRole('button', { name: 'Open conversation' })).toHaveCount(0)
  await card.getByRole('button', { name: 'Open conversation' }).click()
  const d = drawer(page, STEVEN)
  await expect(d).toBeVisible()
  await expect(d.getByRole('log')).toBeFocused()
  await expect(d.getByText('What is the quickest way to explain the Agent SDK to someone new?')).toBeVisible()
  // The fixture's transcript is not on disk.
  await expect(d.getByText("Can't continue this conversation: its transcript is gone.")).toBeVisible()
  await expect(d.getByRole('button', { name: 'Send' })).toBeDisabled()
})

test('T08.02 the card shows the live line "Claude is replying…" only while a reply is pending', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await composer(page).press('Enter')
  const card = page.locator('.cc-task', { hasText: KEVIN })
  await expect(card.getByText('Claude is replying…')).toBeVisible()
  await expect(d.getByRole('log').getByText(REPLY)).toBeVisible()
  await expect(card.getByText('Claude is replying…')).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Open conversation' })).toBeVisible()
})

test('T08.02 a task moved into a project keeps its conversation and the composer still sends', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await composer(page).press('Enter')
  await expect(d.getByRole('button', { name: 'Open conversation' })).toHaveCount(0)
  await expect.poll(async () => (await taskOf('t-kevin')).chat?.messages.length).toBe(2)

  await d.getByLabel('Project', { exact: true }).selectOption({ label: 'Playground' })
  await expect.poll(async () => (await taskOf('t-kevin')).projectId).toBe('p-playground')
  await expect(page.getByRole('region', { name: 'Claude' })).toBeVisible()
  await say(page, 'And what about the second ticket?')
  await expect.poll(async () => (await taskOf('t-kevin')).chat?.messages.length).toBe(4)
  expect(sends).toHaveLength(2)
})

test('T08.02 composer does not send while a reply is pending', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await say(page, 'Take your time #scenario:slow')
  await expect(d.getByText('Claude is replying…')).toBeVisible()
  await composer(page).fill('One more thing')
  await composer(page).press('Enter')
  await expect(d.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(composer(page)).toHaveValue('One more thing')
  await page.waitForTimeout(500)
  expect(sends).toHaveLength(1)
  await expect(d.getByText(/Not sent/)).toHaveCount(0)
})

test('T08.02 Continue in terminal records claude --resume in the conversations folder; Shift+Enter adds a line and focus stays in the composer', async ({ page }) => {
  await start(page, '/general?task=t-kevin')
  const d = drawer(page, KEVIN)
  await expect(d.getByRole('button', { name: 'Continue in terminal' })).toHaveCount(0)
  await d.getByRole('button', { name: 'Talk to Claude about this' }).click()
  await composer(page).press('Control+A')
  await composer(page).pressSequentially('line one')
  await composer(page).press('Shift+Enter')
  await composer(page).pressSequentially('line two')
  await expect(composer(page)).toHaveValue('line one\nline two')
  await composer(page).press('Enter')
  await expect(composer(page)).toBeFocused()
  await expect.poll(async () => (await taskOf('t-kevin')).chat?.messages.length).toBe(2)

  await d.getByRole('button', { name: 'Continue in terminal' }).click()
  const sessionId = (await taskOf('t-kevin')).chat!.sessionId
  await expect
    .poll(() => {
      try {
        return readFileSync(run.openerLog(), 'utf8')
      } catch {
        return ''
      }
    })
    .toContain('--resume')
  const entry = JSON.parse(readFileSync(run.openerLog(), 'utf8').trim().split('\n').at(-1)!)
  expect(entry.target).toBe('terminal')
  expect(entry.argv.slice(-2)).toEqual(['--resume', sessionId])
  expect(entry.folder).toMatch(/conversations$/)
})
