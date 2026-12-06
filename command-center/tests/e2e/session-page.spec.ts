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

test('T16.02 history loads newest last and focus is on the title; the View switch offers both views', async ({ page }) => {
  await page.goto(`${url}/sessions/s-play-1`)
  const title = page.getByRole('heading', { level: 1, name: 'Explore the calendar module' })
  await expect(title).toBeFocused()
  await expect(log(page).getByText('Tidy the README.')).toBeVisible()
  await expect(log(page).getByText('Done. I updated the checklist')).toBeVisible()
  await expect(log(page).getByText('Earlier in this conversation')).toBeVisible()
  // Both views are open since T17.04 (the switch itself is tested in the unit and app specs: a switch here would start a terminal).
  await expect(page.getByRole('radiogroup', { name: 'View' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Terminal' })).toBeEnabled()
  // The rename pen follows the title since T16.13; the mode and model pills are menus since T16.06.
  await expect(page.getByRole('button', { name: 'Edit title' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accept edits, permission mode' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sonnet, model' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Chat' })).toHaveAttribute('aria-checked', 'true')
})

test('T16.18 a title changed on the server shows in the open page without a record fetch (negative: no GET /api/sessions/:id)', async ({ page, request }) => {
  const id = await newSession(request, 'Before the rename')
  const fetched: string[] = []
  page.on('request', (made) => {
    if (made.method() === 'GET' && new URL(made.url()).pathname === `/api/sessions/${id}`) fetched.push(made.url())
  })
  await page.goto(`${url}/sessions/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Before the rename' })).toBeVisible()
  const renamed = await request.patch(`${url}/api/sessions/${id}`, { headers: origin(), data: { title: 'Renamed from curl' } })
  expect(renamed.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Renamed from curl' })).toBeVisible()
  expect(fetched).toEqual([])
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
  const queue = page.getByRole('list', { name: 'Queued messages' })
  await expect(queue.getByText('second message')).toBeVisible()
  await queue.getByRole('button', { name: 'Remove' }).click()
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

test('T16.19 reload mid-tools shows each step once and it finishes in place', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Fix it #scenario:tools #step-ms:4000')
  await expect(log(page).getByText('Reading README.md').first()).toBeVisible()
  await page.reload()
  const steps = log(page).getByRole('button', { name: /^Steps/ })
  await expect(steps).toBeVisible()
  await steps.click()
  // The step that was running is in the log once (negative: no second row from the transcript), as is Juan's message.
  await expect(log(page).getByRole('listitem')).toHaveCount(1)
  await expect(log(page).getByText('Fix it #scenario:tools #step-ms:4000')).toHaveCount(1)
  await expect(log(page).getByText(/^Worked for/)).toBeVisible({ timeout: 20_000 })
  await expect(log(page).getByRole('listitem')).toHaveCount(3)
  await expect(log(page).getByText('Running', { exact: true })).toHaveCount(0)
  await expect(log(page).getByText('Fix it #scenario:tools #step-ms:4000')).toHaveCount(1)
  await expect(log(page).getByText('Done. I updated the checklist, added the two missing steps and ran the tests; they pass.')).toHaveCount(1)
})

test('T16.19 reload mid-long keeps one growing reply', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Write a lot #scenario:long')
  await expect(log(page).getByText(/^word1 /)).toBeVisible()
  await page.reload()
  await expect(log(page).getByText(/^word1 /)).toBeVisible()
  // One reply that grows (negative: no frozen copy above it), and Juan's message once.
  await expect(log(page).getByText(/^word1 /)).toHaveCount(1)
  await expect(log(page).getByText('Write a lot #scenario:long')).toHaveCount(1)
  await expect(log(page).getByText(/^Worked for/)).toBeVisible({ timeout: 20_000 })
  await expect(log(page).getByText(/^word1 .* word200$/)).toHaveCount(1)
  await expect(log(page).getByText(/^word1 /)).toHaveCount(1)
})

test('T16.19 a stopped turn reads as stopped after reload', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Go slowly #scenario:slow')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible({ timeout: 2000 })
  await page.reload()
  await expect(log(page).getByText('Go slowly #scenario:slow')).toBeVisible()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible()
  // Claude's own marker is never shown as something Juan said, and the step the Stop cut is not failed (negative; BUG-099).
  await expect(log(page).getByText(/Request interrupted/)).toHaveCount(0)
  await expect(log(page).getByText(/failed/i)).toHaveCount(0)
  expect(await log(page).innerText()).toMatch(/Stopped by you\. Send a message to continue\.\s*$/)
})

/** The conversation as one string per row of the log: Juan's text, Claude's reply and the steps row each show once (BUG-104). */
const once = async (page: Page, texts: string[]) => {
  for (const text of texts) await expect(log(page).getByText(text, { exact: true })).toHaveCount(1)
}

for (const [scenario, reply] of [
  ['reply', /^Hello\. This is the fake Claude/],
  ['tools', /^Done\. I updated the checklist/],
] as const) {
  test(`T16.21 New session with a quick reply shows the turn once (#scenario:${scenario})`, async ({ page }) => {
    await page.goto(`${url}/projects/p-playground/sessions`)
    await page.getByRole('button', { name: 'New session' }).click()
    await say(page, `Dup check #scenario:${scenario}`)
    await expect(page).toHaveURL(/\/sessions\/[^/?]+$/)
    await expect(log(page).getByText(/^Worked for/)).toBeVisible({ timeout: 20_000 })
    await once(page, [`Dup check #scenario:${scenario}`])
    await expect(log(page).getByText(reply)).toHaveCount(1)
    await expect(log(page).getByText(/^Worked for/)).toHaveCount(1)
    if (scenario === 'tools') await expect(log(page).getByRole('button', { name: /^Steps/ })).toHaveCount(1)
  })
}

test('T16.21 create then navigate at once shows each item once, and once after reload', async ({ page }) => {
  await page.goto(`${url}/projects/p-playground/sessions`)
  const id = await page.evaluate(async () => {
    const made = await fetch('/api/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'x #scenario:reply' }) })
    const { sessionId } = (await made.json()) as { sessionId: string }
    history.pushState({}, '', `/sessions/${sessionId}`)
    dispatchEvent(new PopStateEvent('popstate'))
    return sessionId
  })
  await expect(page).toHaveURL(new RegExp(`/sessions/${id}$`))
  await expect(log(page).getByText(/^Hello\. This is the fake Claude/)).toHaveCount(1)
  await once(page, ['x #scenario:reply'])
  await page.reload()
  await expect(log(page).getByText(/^Hello\. This is the fake Claude/)).toHaveCount(1)
  await once(page, ['x #scenario:reply'])
})

test('T16.21 a second message on an open page streams in and stays once', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'First #scenario:reply')
  await expect(log(page).getByText(/^Worked for/)).toBeVisible({ timeout: 20_000 })
  await say(page, 'Again #scenario:tools')
  await expect(log(page).getByText('Worked for', { exact: false })).toHaveCount(2, { timeout: 20_000 })
  await once(page, ['First #scenario:reply', 'Again #scenario:tools'])
  await expect(log(page).getByText(/^Done\. I updated the checklist/)).toHaveCount(1)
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
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    names.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().slice(0, 40)))
  }
  expect(names).toEqual(['Edit title', 'Chat', 'Session options', 'Session messages', expect.stringContaining('Steps'), ''])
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

/** A session whose log is far taller than the window: twelve short turns streamed into the open page. */
async function longLog(page: Page, request: APIRequestContext) {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await expect(box(page)).toBeVisible()
  for (let n = 1; n <= 12; n++) {
    const sent = await request.post(`${url}/api/sessions/${id}/send`, { headers: origin(), data: { text: `Message number ${n}: ${'a fairly long line of text that wraps. '.repeat(3)}` } })
    expect(sent.status()).toBe(200)
  }
  await expect(log(page).getByText(/^Hello\. This is the fake Claude/)).toHaveCount(12, { timeout: 60_000 })
  return id
}

for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
  test(`T16.02 a log far taller than the window scrolls by itself, not the page, at ${size.width} px`, async ({ page, request }) => {
    await page.setViewportSize(size)
    await longLog(page, request)
    const metrics = await page.evaluate(() => {
      const scroller = document.querySelector('.cc-slog__scroll')!
      return { page: document.documentElement.scrollHeight, window: window.innerHeight, log: scroller.scrollHeight, shown: scroller.clientHeight }
    })
    expect(metrics.log).toBeGreaterThan(metrics.shown)
    expect(metrics.page).toBe(metrics.window)
    await page.evaluate(() => window.scrollTo(0, 500))
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
  })
}

test('T16.02 focus lands in the box after Stop by keyboard or mouse, and Stop from the menu returns to its button', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await say(page, 'Go slowly #scenario:slow')
  const stop = page.getByRole('button', { name: 'Stop' })
  await stop.focus()
  await page.keyboard.press('Enter')
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible()
  await expect(box(page)).toBeFocused()

  await say(page, 'Again slowly #scenario:slow')
  await stop.click()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toHaveCount(2)
  await expect(box(page)).toBeFocused()

  await say(page, 'Once more #scenario:slow')
  await expect(stop).toBeVisible()
  await page.getByRole('button', { name: 'Session options' }).click()
  await page.getByRole('menuitem', { name: /Stop/ }).click()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Session options' })).toBeFocused()
})

test('T16.02 Remove on a queued row hands focus to the next row (its Edit, the first button), then the previous one, then the box', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await say(page, 'Go slowly #scenario:slow')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await say(page, 'queued one')
  await say(page, 'queued two')
  const remove = (name: string) => page.getByRole('group', { name: `Queued: ${name}` }).getByRole('button', { name: 'Remove' })
  const edit = (name: string) => page.getByRole('group', { name: `Queued: ${name}` }).getByRole('button', { name: 'Edit' })
  await expect(remove('queued two')).toBeVisible()
  await remove('queued one').focus()
  await page.keyboard.press('Enter')
  await expect(edit('queued two')).toBeFocused()
  await remove('queued two').focus()
  await page.keyboard.press('Enter')
  await expect(box(page)).toBeFocused()
  await page.getByRole('button', { name: 'Stop' }).click()
})

test('T16.02 "New messages" goes to the end and the log keeps focus', async ({ page, request }) => {
  const id = await longLog(page, request)
  await log(page).evaluate((el) => (el.scrollTop = 0))
  await request.post(`${url}/api/sessions/${id}/send`, { headers: origin(), data: { text: 'one more' } })
  const more = page.getByRole('button', { name: 'New messages' })
  await expect(more).toBeVisible()
  await more.click()
  await expect(log(page)).toBeFocused()
  expect(await log(page).evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(40)
})

test('T16.02 the area keys give the same visible ring as Tab, and a click on the log gives none', async ({ page }) => {
  await page.goto(`${url}/sessions/s-play-1`)
  await box(page).click()
  const ring = (locator: ReturnType<Page['getByRole']>) => locator.evaluate((el) => ({ style: getComputedStyle(el).outlineStyle, width: getComputedStyle(el).outlineWidth }))
  await page.keyboard.press('Control+BracketRight')
  await expect(page.getByRole('radio', { name: 'Chat' })).toBeFocused()
  expect(await ring(page.getByRole('radio', { name: 'Chat' }))).toEqual({ style: 'solid', width: '2px' })
  await page.keyboard.press('Control+BracketRight')
  await expect(log(page)).toBeFocused()
  expect(await ring(log(page))).toEqual({ style: 'solid', width: '2px' })
  await box(page).click()
  await log(page).click({ position: { x: 5, y: 5 } })
  await expect(log(page)).toBeFocused()
  await expect(log(page)).not.toHaveAttribute('data-area-focus', '')
})

test('T16.02 lists in Claude\'s text get disc, circle and number markers (design gallery, same cc-prose rules)', async ({ page }) => {
  await page.goto(`${url}/__ds`)
  const marker = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).listStyleType)
  expect(await marker('.cc-prose > ul')).toBe('disc')
  expect(await marker('.cc-prose ul ul')).toBe('circle')
  expect(await marker('.cc-prose > ol')).toBe('decimal')
})

// T16.26 (BUG-103, BUG-126): nothing in the log is wider than the log; only code, diffs, tables and the terminal scroll sideways inside their own boxes.
const sideways = (page: Page) =>
  page.evaluate(() => {
    const scroller = document.querySelector('[role=log]') as HTMLElement
    return { log: scroller.scrollWidth - scroller.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })

/** A stopped session with one step row (a Bash call the Stop cut) and the stopped row. */
async function stoppedWithStep(page: Page, request: APIRequestContext) {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await say(page, 'Go slowly #scenario:slow')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(log(page).getByText('Stopped by you. Send a message to continue.')).toBeVisible({ timeout: 2000 })
  await expect(log(page).getByRole('button', { name: /^Steps/ })).toBeVisible()
}

for (const width of [360, 320]) {
  test(`T16.26 at ${width} px the log has no sideways scroll with a step row and a stopped row`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 700 })
    await stoppedWithStep(page, request)
    expect(await sideways(page)).toEqual({ log: 0, page: 0 })
    await page.goto(`${url}/sessions/s-play-1`)
    await expect(log(page).getByRole('button', { name: /^Steps/ })).toBeVisible()
    expect(await sideways(page)).toEqual({ log: 0, page: 0 })
  })
}

test('T16.26 a long word and path wrap; a wide code block scrolls in its own box (negative: its text is not wrapped or cut)', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 700 })
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await say(page, 'Show me #scenario:wide')
  await expect(log(page).getByText(/W{200}/)).toBeVisible({ timeout: 20_000 })
  await log(page).getByRole('button', { name: /^Steps/ }).click()
  expect(await sideways(page)).toEqual({ log: 0, page: 0 })

  const code = log(page).locator('.cc-code__pre')
  await expect(code).toHaveCount(1)
  const pre = await code.evaluate((el) => ({ scroll: el.scrollWidth, shown: el.clientWidth, height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight), white: getComputedStyle(el).whiteSpace }))
  expect(pre.scroll).toBeGreaterThan(pre.shown)
  expect(pre.white).toBe('pre')
  expect(pre.height).toBeLessThan(pre.line * 2 + 40)
  await expect(code).toContainText('const wideLineInsideTheCodeBlock = computeSomethingVeryLong(argumentNumberOne, argumentNumberTwo, argumentNumberThree)')
})

test('T16.26 at 1440 px the steps row sits inside the log column and nothing scrolls sideways (negative: no change to the wide layout)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${url}/sessions/s-play-1`)
  const steps = log(page).getByRole('button', { name: /^Steps/ })
  await expect(steps).toBeVisible()
  expect(await sideways(page)).toEqual({ log: 0, page: 0 })
  const rows = await page.evaluate(() => {
    const inner = document.querySelector('.cc-slog__inner')!.getBoundingClientRect()
    const head = document.querySelector('.cc-act__head')!.getBoundingClientRect()
    return { headLeft: head.left - inner.left, headRight: inner.right - head.right }
  })
  // The pill hangs 6 px to the left of the text column (padding 4 px, margin -6 px) and ends at the column's content edge.
  expect(rows).toEqual({ headLeft: -2, headRight: 4 })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.26 axe is clean at 360 px in ${colorScheme} with the wide reply`, async ({ page, request }) => {
    await page.setViewportSize({ width: 360, height: 700 })
    const id = await newSession(request)
    await readyForAxe(page, colorScheme, () => page.goto(`${url}/sessions/${id}`))
    await say(page, 'Show me #scenario:wide')
    await expect(log(page).getByText(/W{200}/)).toBeVisible({ timeout: 20_000 })
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}
