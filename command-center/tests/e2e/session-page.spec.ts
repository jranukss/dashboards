import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.02: the session page on the fake SDK (`#scenario:<name>` ends a message). Every test that sends makes its own session, so the
// shared server never carries a turn from one test into another; `s-play-1` (fixture history) is only read.

let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''
const origin = () => ({ origin: url })

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = run.url
})
test.afterAll(async () => {
  await run.stop()
})

async function newSession(request: APIRequestContext, title = 'E2E session') {
  const made = await request.post(`${url}/api/sessions`, { headers: origin(), data: { owner: { kind: 'project', projectId: 'p-playground' }, title } })
  expect(made.status()).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}

const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
const log = (page: Page) => page.getByRole('log', { name: 'Session messages' })

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

test('T16.02 history loads newest last, focus is on the title, and Terminal is disabled', async ({ page }) => {
  await page.goto(`${url}/sessions/s-play-1`)
  const title = page.getByRole('heading', { level: 1, name: 'Explore the calendar module' })
  await expect(title).toBeFocused()
  await expect(log(page).getByText('Tidy the README.')).toBeVisible()
  await expect(log(page).getByText('Done. I updated the checklist')).toBeVisible()
  await expect(log(page).getByText('Earlier in this conversation')).toBeVisible()
  const terminal = page.getByRole('radio', { name: 'Terminal' })
  await expect(terminal).toBeDisabled()
  await expect(terminal).toHaveAttribute('title', 'Comes with the terminal view')
  // Nothing on the page offers what it cannot do yet: no rename pen, no mode or model menu, the mode as plain text.
  await expect(page.getByRole('button', { name: 'Edit title' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /permission mode|, model/ })).toHaveCount(0)
  await expect(page.getByText('Accept edits, permission mode')).toBeAttached()
  await page.getByRole('radio', { name: 'Chat' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Chat' })).toHaveAttribute('aria-checked', 'true')
})

test('T16.02 send streams tools and a reply', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await say(page, 'Fix it #scenario:tools')
  await expect(log(page).getByText('Fix it #scenario:tools')).toBeVisible()
  await expect(log(page).getByRole('button', { name: /Steps/ })).toBeVisible()
  await expect(log(page).getByText('Done. I updated the checklist, added the two missing steps and ran the tests; they pass.')).toBeVisible()
  await expect(log(page).getByText(/^Worked for/)).toBeVisible()
  await expect(box(page)).toBeFocused()
  await expect(box(page)).toHaveValue('')
})

test('T16.02 a message sent while Claude works is queued, Remove takes it out, and Stop interrupts a slow turn', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Go slowly #scenario:slow')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await say(page, 'second message')
  const queue = page.getByRole('group', { name: 'Queued messages' })
  await expect(queue.getByText('second message')).toBeVisible()
  await queue.getByRole('button', { name: /Remove queued message/ }).click()
  await expect(queue).toBeHidden()
  await say(page, 'third message')
  await expect(queue.getByText('third message')).toBeVisible()
  const started = Date.now()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible({ timeout: 2000 })
  expect(Date.now() - started).toBeLessThan(2500)
  // Stop pauses what was queued: in neither place, and Claude never starts on it (negative).
  await expect(queue).toBeHidden()
  await expect(log(page).getByText(/second message|third message/)).toHaveCount(0)
  await expect(box(page)).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeHidden()
  const live = await (await request.get(`${url}/api/sessions/${id}/live`)).json()
  expect(live.live.state).toBe('none')
})

test('T16.02 Close keeps Claude working', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/projects/p-playground`)
  // What opens the session is a link on this page; Close puts focus back on it.
  const opener = page.getByRole('link', { name: /^General tasks/ })
  await opener.focus()
  await page.evaluate((url) => {
    window.history.pushState({}, '', url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, `/sessions/${id}`)
  await say(page, 'Go slowly #scenario:slow')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.getByRole('button', { name: 'Session options' }).click()
  await expect(page.getByRole('menuitem', { name: /Stop/ })).toBeVisible()
  await page.getByRole('menuitem', { name: /Close/ }).click()
  await expect(page).toHaveURL(/\/projects\/p-playground$/)
  await expect(opener).toBeFocused()
  const live = await (await request.get(`${url}/api/sessions/${id}/live`)).json()
  expect(live.live.state).toBe('working')
  await request.post(`${url}/api/sessions/${id}/interrupt`, { headers: origin(), data: {} })
})

test('T16.02 reload mid-turn keeps streaming', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Write a lot #scenario:long')
  await expect(log(page).getByText('Claude is working')).toBeVisible()
  await page.reload()
  await expect(log(page).getByText('Claude is working')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(log(page).getByText(/^Worked for/)).toBeVisible({ timeout: 20_000 })
})

test('T16.02 area keys from the composer cycle and wrap', async ({ page }) => {
  await page.goto(`${url}/sessions/s-play-1`)
  await box(page).click()
  await page.keyboard.press('Control+BracketRight')
  await expect(page.getByRole('radio', { name: 'Chat' })).toBeFocused()
  await page.keyboard.press('Control+BracketRight')
  await expect(log(page)).toBeFocused()
  await page.keyboard.press('Control+BracketRight')
  await expect(box(page)).toBeFocused()
  await expect(box(page)).toHaveValue('')
  await page.keyboard.press('Control+BracketLeft')
  await expect(log(page)).toBeFocused()
  await page.keyboard.press('Control+Shift+BracketRight')
  await expect(log(page)).toBeFocused()
})

test('T16.02 a folder that is missing and an archived project block the box with their reasons', async ({ page }) => {
  await page.goto(`${url}/sessions/s-acme-1`)
  await expect(page.getByText("Can't send: Acme Portal's folder isn't on this machine any more.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change folder' })).toBeVisible()
  await expect(box(page)).toBeDisabled()
  await page.goto(`${url}/sessions/s-oldsite-1`)
  await expect(page.getByText('This project is archived. Unarchive it to continue.')).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'View' })).toHaveCount(0)
  await expect(box(page)).toBeDisabled()
  await page.goto(`${url}/sessions/nope`)
  await expect(page.getByRole('heading', { name: "That session isn't here any more" })).toBeVisible()
})

test('T16.02 keyboard order matches the design', async ({ page }) => {
  await page.goto(`${url}/sessions/s-play-1`)
  await page.getByRole('heading', { level: 1 }).focus()
  const names: string[] = []
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab')
    names.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().slice(0, 40)))
  }
  expect(names).toEqual(['Chat', 'Session options', 'Session messages', expect.stringContaining('Steps'), ''])
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.02 axe is clean on idle, working and stopped in ${colorScheme}`, async ({ page, request }) => {
    await readyForAxe(page, colorScheme, () => page.goto(`${url}/sessions/s-play-1`))
    await expect(log(page).getByText('Tidy the README.')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    await page.goto(`${url}/sessions/${await newSession(request)}`)
    await say(page, 'Go slowly #scenario:slow')
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
    await expect(log(page).getByText('Claude is working')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])

    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}

test('T16.02 at 360 px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(`${url}/sessions/s-play-1`)
  await expect(log(page).getByText('Tidy the README.')).toBeVisible()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(wide).toBe(false)
})
