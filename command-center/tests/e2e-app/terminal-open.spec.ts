import { expect, test } from '@playwright/test'
import { appUnderTest } from './app.ts'

// T18.04: a v1 task that had a terminal session continues in the app's terminal view; nothing opens Windows Terminal or cmd, and the
// card and the drawer have no "Open in terminal" action. The default fixture's `t-waiting` carries a v1 desktop link, which loads as an app session.
test.setTimeout(120_000)

const app = appUnderTest()

test('T18.04 Continue in terminal opens the in-app terminal: no terminal action on the drawer, one window, the pane shows (AC 1)', async () => {
  const { page, electron } = app()
  await expect(page.getByRole('main')).toBeVisible()
  const origin = new URL(page.url()).origin

  await page.goto(`${origin}/?task=t-waiting`)
  const drawer = page.getByRole('dialog')
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('button', { name: /terminal/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /(Continue|Open) in (a )?terminal/i })).toHaveCount(0)

  await drawer.getByRole('button', { name: 'Open conversation' }).first().click()
  await expect(page).toHaveURL(/\/sessions\/s-t-waiting$/)
  await page.getByRole('radio', { name: 'Terminal' }).click()
  await expect(page.getByRole('region', { name: 'Claude terminal' })).toBeVisible()
  expect(electron.windows()).toHaveLength(1)
})
