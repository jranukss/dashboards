import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { ClaudeSession, Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// T18.03: the Claude desktop hand-off is gone. The `default` store still holds v1's desktop links (t-review-1 on fx-finished, t-waiting on
// fx-asked); they load as app sessions that continue by `claude --resume`. The fake SDK stands in for Claude (R-Q-3).
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

const taskOf = async (id: string) => (await run.state()).tasks.find((t: Task) => t.id === id)!
const sessionOf = async (id: string) => (await run.state()).sessions.find((s: ClaudeSession) => s.id === id)!

test('T18.03 t-review-1 opens in chat with history and continues the same session', async ({ page }) => {
  expect((await taskOf('t-review-1')).session).toMatchObject({ kind: 'app', appSessionId: 's-t-review-1' })
  const record = await sessionOf('s-t-review-1')
  expect(record).toMatchObject({ claudeSessionId: 'fx-finished', owner: { kind: 'task', taskId: 't-review-1' }, view: 'chat' })
  expect((await taskOf('t-review-1')).history.at(-1)).toMatchObject({ text: 'Conversation moved from Claude desktop. It continues here.' })

  await page.goto(`${run.url}/projects/p-playground?task=t-review-1`)
  await page.getByRole('dialog', { name: 'Tidy the README' }).getByRole('button', { name: 'Open conversation' }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/s-t-review-1`)
  await expect(page.getByRole('log', { name: 'Session messages' })).toContainText('Done. I updated the checklist')

  await page.getByRole('textbox', { name: 'Message to Claude' }).fill('one more thing #scenario:reply')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('log', { name: 'Session messages' })).toContainText('one more thing')
  // The same record continues: no second session was made for the task.
  expect((await run.state()).sessions.filter((s: ClaudeSession) => s.owner.kind === 'task' && s.owner.taskId === 't-review-1')).toHaveLength(1)
  expect((await sessionOf('s-t-review-1')).claudeSessionId).toBe('fx-finished')
})

test('T18.03 a desktop question shows its text and Respond opens the chat; no link to the desktop app is made', async ({ page }) => {
  await page.goto(`${run.url}/projects/p-playground?task=t-waiting`)
  const drawer = page.getByRole('dialog', { name: 'Pick a date library' })
  await expect(drawer.getByLabel('The question')).toContainText('Which date library should the calendar use?')
  await drawer.getByRole('button', { name: 'Respond' }).click()
  await expect(page).toHaveURL(`${run.url}/sessions/s-t-waiting`)
  const opener = run.openerLog()
  expect(opener && existsSync(opener) ? readFileSync(opener, 'utf8') : '').toBe('')
})
