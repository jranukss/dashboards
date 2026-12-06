import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.16, T16.17: paused messages on the session page (and editing them), on the fake SDK. Every test makes its own session (`#scenario:slow` runs until Stop).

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

async function newSession(request: APIRequestContext) {
  const made = await request.post(`${url}/api/sessions`, { headers: { origin: url }, data: { owner: { kind: 'project', projectId: 'p-playground' }, title: 'Paused messages' } })
  expect(made.status()).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}

const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const log = (page: Page) => page.getByRole('log', { name: 'Session messages' })
const status = (page: Page) => page.locator('.cc-slog > [role="status"]')
const paused = (page: Page, text: string) => page.getByRole('group', { name: `Paused: ${text}` })
const STOPPED = 'Stopped by you. Send a message to continue.'

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

/** A slow turn with these messages queued behind it, then Stop: they turn Paused. */
async function pauseQueue(page: Page, request: APIRequestContext, texts: string[]) {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Go slowly #scenario:slow')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  for (const text of texts) {
    await say(page, text)
    await expect(page.getByRole('group', { name: `Queued: ${text}` })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(log(page).getByText(STOPPED)).toBeVisible()
  for (const text of texts) await expect(paused(page, text)).toBeVisible()
  return id
}

test('T16.16 slow turn, queue two, Stop: two Paused rows, nothing sent; reload keeps them', async ({ page, request }) => {
  const id = await pauseQueue(page, request, ['second', 'third'])
  await expect(page.getByRole('list', { name: 'Paused messages' }).getByRole('group')).toHaveCount(2)
  await expect(page.locator('.cc-composer__ptext')).toHaveText("Claude hasn't read these 2 messages yet. They go in order after your next message, or press Resume.")
  await expect(page.getByRole('button', { name: 'Resume: send 2 paused messages in order' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Remove all: remove 2 paused messages' })).toBeEnabled()
  await expect(status(page)).toHaveText(/^Claude hasn't read these 2 messages yet\./)
  // Not in the conversation (Claude never saw them), and no turn starts (negative).
  await expect(log(page).getByText(/second|third/)).toHaveCount(0)
  expect((await (await request.get(`${url}/api/sessions/${id}/live`)).json()).live.state).toBe('none')

  await page.reload()
  await expect(paused(page, 'second')).toBeVisible()
  await expect(paused(page, 'third')).toBeVisible()
  await expect(status(page)).toHaveText('')
  await expect(log(page).getByText(/second|third/)).toHaveCount(0)
  expect((await (await request.get(`${url}/api/sessions/${id}/live`)).json()).live.state).toBe('none')
})

test('T16.16 Send on one paused row delivers it, the other turns Queued and then goes, the draft stays', async ({ page, request }) => {
  await pauseQueue(page, request, ['second', 'third'])
  await box(page).fill('half typed')
  await paused(page, 'third').getByRole('button', { name: 'Send' }).click()
  await expect(log(page).getByText('third')).toBeVisible()
  await expect(log(page).getByText('second')).toBeVisible()
  await expect(page.getByRole('list', { name: /messages$/ })).toHaveCount(0)
  await expect(box(page)).toHaveValue('half typed')
  expect(await log(page).innerText()).toMatch(/third[\s\S]*second/)
})

test('T16.16 a message from the box sends the paused ones after it, one per turn', async ({ page, request }) => {
  await pauseQueue(page, request, ['second', 'third'])
  // Every sentence the status region takes from here on.
  await page.evaluate(() => {
    const said: string[] = []
    Object.assign(window, { said })
    const region = document.querySelector('.cc-slog > [role="status"]')!
    new MutationObserver(() => said.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
  })
  await say(page, 'correction')
  await expect(log(page).getByText('correction')).toBeVisible()
  await expect(log(page).getByText('third')).toBeVisible()
  await expect(page.getByRole('list', { name: /messages$/ })).toHaveCount(0)
  expect(await log(page).innerText()).toMatch(/correction[\s\S]*second[\s\S]*third/)
  // The lift is announced once, and the pause is not announced again when the turns end normally (negative).
  const said = await page.evaluate(() => (window as unknown as { said: string[] }).said)
  expect(said.filter((text) => text === 'Your paused messages go to Claude after this turn.')).toHaveLength(1)
  expect(said.filter((text) => text.startsWith("Claude hasn't read"))).toHaveLength(0)
})

test('T16.16 Resume sends them in order, with focus in the box', async ({ page, request }) => {
  await pauseQueue(page, request, ['second', 'third'])
  await page.getByRole('button', { name: 'Resume: send 2 paused messages in order' }).click()
  await expect(log(page).getByText('third')).toBeVisible()
  await expect(box(page)).toBeFocused()
  await expect(page.getByRole('list', { name: /messages$/ })).toHaveCount(0)
  expect(await log(page).innerText()).toMatch(/second[\s\S]*third/)
  // Resume is not announced as a lift (negative).
  await expect(status(page)).not.toContainText('Your paused message')
})

test('T16.16 Remove on a paused row asks nothing and moves focus; Remove all clears the rest and says so', async ({ page, request }) => {
  const id = await pauseQueue(page, request, ['one', 'two', 'three'])
  await paused(page, 'one').getByRole('button', { name: 'Remove' }).click()
  await expect(paused(page, 'one')).toBeHidden()
  await expect(paused(page, 'two').getByRole('button', { name: 'Send' })).toBeFocused()
  await page.getByRole('button', { name: 'Remove all: remove 2 paused messages' }).click()
  await expect(page.getByRole('list', { name: /messages$/ })).toHaveCount(0)
  await expect(status(page)).toHaveText('Removed 2 paused messages.')
  await expect(box(page)).toBeFocused()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  // None of them is ever sent (negative).
  await expect(log(page).getByText(/one|two|three/)).toHaveCount(0)
  expect((await (await request.get(`${url}/api/sessions/${id}/live`)).json()).live.state).toBe('none')
})

test('T16.16 Home, the board and the sidebar show nothing because of paused messages (negative)', async ({ page, request }) => {
  const id = await pauseQueue(page, request, ['second', 'third'])
  await page.goto(`${url}/`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/paused/i)).toHaveCount(0)
  await page.goto(`${url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/paused/i)).toHaveCount(0)
  const state = await (await request.get(`${url}/api/sessions/${id}/live`)).json()
  expect(state.items.filter((item: { paused?: true }) => item.paused)).toHaveLength(2)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`T16.16 keyboard reaches every action and axe is clean with three paused rows, ${scheme}`, async ({ page, request }) => {
    await readyForAxe(page, scheme, () => pauseQueue(page, request, ['one', 'two', 'three']))
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    // Tab order from the box backwards: the rows' buttons, then Remove all and Resume.
    const reached: string[] = []
    await box(page).focus()
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Shift+Tab')
      reached.push((await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')).trim())
    }
    expect(reached).toEqual(expect.arrayContaining(['Resume: send 3 paused messages in order', 'Remove all: remove 3 paused messages']))
    expect(reached.filter((name) => name === 'Send')).toHaveLength(3)
    expect(reached.filter((name) => name === 'Edit')).toHaveLength(3)
    expect(reached.filter((name) => name === 'Remove')).toHaveLength(3)
  })
}

test('T16.16 no sideways scroll at 360 px with three paused rows', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await pauseQueue(page, request, ['one', 'two', 'three'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
})

test('T16.17 edit then send delivers the new text, and the edit sent nothing by itself', async ({ page, request }) => {
  const id = await pauseQueue(page, request, ['second'])
  await paused(page, 'second').getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('textbox', { name: 'Edit paused message' })
  await expect(edit).toBeFocused()
  await edit.fill('second, fixed')
  await edit.press('Enter')
  await expect(paused(page, 'second, fixed')).toBeVisible()
  await expect(paused(page, 'second, fixed').getByRole('button', { name: 'Edit' })).toBeFocused()
  await expect(log(page).getByText(/second/)).toHaveCount(0)
  expect((await (await request.get(`${url}/api/sessions/${id}/live`)).json()).live.state).toBe('none')

  await paused(page, 'second, fixed').getByRole('button', { name: 'Send' }).click()
  await expect(log(page).getByText('second, fixed')).toBeVisible()
  await expect(log(page).getByText('second', { exact: true })).toHaveCount(0)
})

test('T16.17 edit a queued message: the queue waits while the box is open, Save sends it, the next stays queued', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Go #scenario:tools #step-ms:1500')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await say(page, 'A')
  await say(page, 'B')
  const queued = (text: string) => page.getByRole('group', { name: `Queued: ${text}` })
  await expect(queued('B')).toBeVisible()
  await queued('A').getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('textbox', { name: 'Edit queued message' })
  await expect(edit).toBeFocused()
  // The turn ends normally; Claude takes neither message while A is held (negative).
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden({ timeout: 20_000 })
  await page.waitForTimeout(1500)
  expect((await (await request.get(`${url}/api/sessions/${id}/live`)).json()).live.state).toBe('none')
  await expect(queued('A')).toBeVisible()
  await expect(queued('B')).toBeVisible()

  await edit.fill('A, edited #scenario:slow')
  await edit.press('Enter')
  await expect(log(page).getByText('A, edited')).toBeVisible()
  await expect(queued('B')).toBeVisible()
  await expect(queued('B').getByRole('button', { name: 'Edit' })).toBeFocused()
  await page.getByRole('button', { name: 'Stop' }).click()
})
