import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// T17.01: the terminal WebSocket in the browser harness, where node-pty runs in plain Node (T14.01). The page opens the
// socket itself, as the terminal pane will; its Origin is the server's own, so it needs no token. The stub `claude` runs
// in a real pseudo-terminal. `s-oldsite-1` has no transcript yet, so its first open is a new session; no other spec opens it.
const SESSION = 's-oldsite-1'
const CLAUDE_SESSION = 'a8d3f6b1-0e27-4c95-b4a2-7c1e9d5f3b68'

let run: Awaited<ReturnType<typeof startFixtureServer>>
// The hook below has its own budget; each test gets the same, because its first page load and a 20 s wait for the banner are inside the test.
test.beforeEach(() => {
  test.setTimeout(120_000)
})

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  // `p-oldsite` is archived in the fixture and an archived project's sessions refuse the terminal (T15.13, BUG-093): the tests need it open.
  const headers = { origin: run.url, 'content-type': 'application/json' }
  const { store } = (await (await fetch(`${run.url}/api/state`)).json()) as { store: { projects: { id: string; rev: number }[] } }
  const rev = store.projects.find((p) => p.id === 'p-oldsite')!.rev
  const unarchived = await fetch(`${run.url}/api/commands`, { method: 'POST', headers, body: JSON.stringify({ type: 'project.unarchive', payload: { id: 'p-oldsite' }, expect: { rev } }) })
  expect(unarchived.status).toBe(200)
})
test.afterAll(async () => {
  await run.stop()
})

/** Opens the terminal socket in the page and keeps every frame and the close in `window.term`. */
async function connect(page: Page) {
  await page.evaluate(
    ({ id }) =>
      new Promise<void>((resolve, reject) => {
        const state = { frames: [] as string[], closed: undefined as { code: number; reason: string } | undefined, socket: new WebSocket(`ws://${location.host}/api/terminal/${id}`) }
        ;(window as unknown as { term: typeof state }).term = state
        state.socket.onmessage = (event) => state.frames.push(String(event.data))
        state.socket.onclose = (event) => (state.closed = { code: event.code, reason: event.reason })
        state.socket.onopen = () => resolve()
        state.socket.onerror = () => reject(new Error('the terminal socket did not open'))
      }),
    { id: SESSION },
  )
}

const send = (page: Page, frame: object) => page.evaluate((text) => (window as unknown as { term: { socket: WebSocket } }).term.socket.send(text), JSON.stringify(frame))
const output = (page: Page) => page.evaluate(() => (window as unknown as { term: { frames: string[] } }).term.frames.join(''))
const closed = (page: Page) => page.evaluate(() => (window as unknown as { term: { closed?: { code: number; reason: string } } }).term.closed)

/** Every user line of the session's transcript in the fixture Claude home. */
function userLines(): string[] {
  const claudeHome = /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim()
  const projects = path.join(claudeHome, 'projects')
  const file = readdirSync(projects).map((dir) => path.join(projects, dir, `${CLAUDE_SESSION}.jsonl`)).find((candidate) => existsSync(candidate))
  if (!file) return []
  return readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((entry) => entry.type === 'user').map((entry) => entry.message.content)
}

test('T17.01 open starts the stub in a terminal, input is echoed and reaches the transcript, output made while away is replayed, /exit ends it (AC 1, 3, 4)', async ({ page }) => {
  await page.goto(run.url)
  // The socket only opens a terminal for a session whose view is the terminal (T17.09): the switch puts it there and starts the stub, the open frame attaches.
  const switched = await fetch(`${run.url}/api/sessions/${SESSION}/view`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ to: 'terminal' }) })
  expect(switched.status).toBe(200)
  await connect(page)
  await send(page, { t: 'open', cols: 100, rows: 30 })
  await expect.poll(() => output(page), { timeout: 20_000 }).toContain('Stub Claude Code')
  const banner = await output(page)
  expect(banner).toContain(`session ${CLAUDE_SESSION}`)
  expect(banner).toContain('Fixture Old Site')

  await send(page, { t: 'in', d: 'hello\r' })
  await expect.poll(() => output(page), { timeout: 10_000 }).toContain('echo: hello')
  expect(userLines()).toEqual(['hello'])

  // The numbers print while the pane is gone; the next connection starts with them.
  await send(page, { t: 'in', d: 'count 3\r' })
  await page.evaluate(() => (window as unknown as { term: { socket: WebSocket } }).term.socket.close())
  await expect.poll(() => closed(page)).toBeDefined()
  await page.waitForTimeout(3500)
  await connect(page)
  await expect.poll(() => output(page), { timeout: 10_000 }).toMatch(/1\r\n2\r\n3\r\n/)
  expect(await output(page)).toContain('echo: hello')

  await send(page, { t: 'in', d: '/exit\r' })
  await expect.poll(() => closed(page), { timeout: 10_000 }).toEqual({ code: 4000, reason: 'exit:0' })
})

test('T17.01 a page of another origin cannot open the terminal, and an unknown session is refused (AC 6)', async ({ page }) => {
  const host = new URL(run.url).host
  await page.goto('about:blank')
  const open = (url: string) =>
    page.evaluate(
      (target) =>
        new Promise<boolean>((resolve) => {
          const socket = new WebSocket(target)
          socket.onopen = () => (socket.close(), resolve(true))
          socket.onerror = () => resolve(false)
        }),
      url,
    )
  expect(await open(`ws://${host}/api/terminal/${SESSION}`), 'about:blank sends Origin null').toBe(false)
  await page.goto(run.url)
  expect(await open(`ws://${host}/api/terminal/no-such-session`), 'an unknown id').toBe(false)
  expect(await open(`ws://${host}/api/terminal/${SESSION}`), 'the page’s own origin opens').toBe(true)
})
