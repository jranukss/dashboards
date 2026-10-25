import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The page's data layer is not mounted by any screen yet (T04.01), so each tab loads the module itself,
// the way the app will: the first hook subscription calls `cache.connect()`.
const CACHE = '/src/data/cache.ts'
const COMMANDS = '/src/data/commands.ts'

async function openTab(page: Page) {
  await page.goto('/')
  await page.evaluate(async ([cache]) => {
    const { cache: data } = await import(/* @vite-ignore */ cache)
    data.connect()
  }, [CACHE])
  await expect.poll(() => page.evaluate(async ([cache]) => (await import(/* @vite-ignore */ cache)).cache.loaded(), [CACHE])).toBe(true)
}

const titleOf = (page: Page, id: string) =>
  page.evaluate(async ([cache, taskId]) => (await import(/* @vite-ignore */ cache)).cache.task(taskId)?.title ?? null, [CACHE, id])

test('T02.06 two tabs see each other\'s changes', async ({ browser }) => {
  const context = await browser.newContext()
  const a = await context.newPage()
  const b = await context.newPage()
  await openTab(a)
  await openTab(b)

  const id = await a.evaluate(async ([commands]) => {
    const { send } = await import(/* @vite-ignore */ commands)
    const reply = await send({ type: 'task.create', payload: { title: 'Seen in two tabs' } })
    return reply.result.changed[0].id as string
  }, [COMMANDS])
  await expect.poll(() => titleOf(b, id), { timeout: 1000 }).toBe('Seen in two tabs')

  await a.evaluate(async ([commands, taskId]) => {
    const { send } = await import(/* @vite-ignore */ commands)
    await send({ type: 'task.patch', payload: { id: taskId, set: { title: 'Renamed in tab A' } }, expect: { title: 'Seen in two tabs' } })
  }, [COMMANDS, id])
  await expect.poll(() => titleOf(b, id), { timeout: 1000 }).toBe('Renamed in tab A')

  // Tab B still believes the old title, edits it, and is told the newer one (409).
  const reply = await b.evaluate(async ([commands, taskId]) => {
    const { send } = await import(/* @vite-ignore */ commands)
    const sent = await send({ type: 'task.patch', payload: { id: taskId, set: { title: 'Typed in tab B' } }, expect: { title: 'Seen in two tabs' } })
    return sent.kind as string
  }, [COMMANDS, id])
  expect(reply).toBe('conflict')
  expect(await titleOf(b, id)).toBe('Renamed in tab A')

  await context.close()
})

test('T02.06 a delete made in a tab that is then closed is final after the 30 s grace period', async ({ browser, baseURL }) => {
  test.setTimeout(75_000)
  const context = await browser.newContext()
  const a = await context.newPage()
  const observer = await context.newPage()
  await openTab(a)
  await openTab(observer)

  const id = await a.evaluate(async ([commands]) => {
    const { send } = await import(/* @vite-ignore */ commands)
    const created = await send({ type: 'task.create', payload: { title: 'Deleted, then the tab closes' } })
    const task = created.result.changed[0]
    await send({ type: 'task.delete', payload: { id: task.id }, expect: { rev: task.rev } })
    return task.id as string
  }, [COMMANDS])
  const pending = async () => (await (await context.request.get(`${baseURL}/api/state`)).json()).store.pendingDeletes.filter((d: { recordId: string }) => d.recordId === id).length
  expect(await pending()).toBe(1)

  await a.close()
  // Not at the moment of the close: a brief drop must not make Undo useless.
  await observer.waitForTimeout(500)
  expect(await pending()).toBe(1)
  await expect.poll(pending, { timeout: 40_000, intervals: [1000] }).toBe(0)
  await context.close()
})
