import { expect, test } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The `default` store: Acme has 1 note and Globex 2 this week, Initech and Umbrella Health 1 each last week, and the removed Hooli Old 1 three weeks ago. The `empty` store has no clients.
let run: Awaited<ReturnType<typeof startFixtureServer>>
let empty: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  empty = await startFixtureServer('empty')
})

test.afterAll(async () => {
  await run.stop()
  await empty.stop()
})

test('T10.01 header week and due', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 9, 17, 12, 0) })
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { level: 1, name: 'Weekly sync notes' })).toBeVisible()
  await expect(page.getByText('This week: Wed, Oct 14 – Tue, Oct 20')).toBeVisible()
  await expect(page.getByText('Due Tuesday · in 3 days')).toBeVisible()
  await expect(page.getByRole('link', { name: /Weekly sync notes/ })).toContainText('due Tue')
})

test('T10.01 cards in Clients order, empty ones say Nothing this week', async ({ page }) => {
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Acme Corp', 'Globex', 'Initech', 'Umbrella Health'])
  await expect(page.getByRole('region', { name: 'Acme Corp' }).locator('.cc-notes__item')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Globex' }).locator('.cc-notes__item')).toHaveCount(2)
  await expect(page.getByRole('region', { name: 'Umbrella Health' })).toContainText('Nothing this week.')
  await expect(page.getByRole('region', { name: 'Initech' })).toContainText('Nothing this week.')
  await expect(page.locator('.cc-head__meta')).toContainText('3 notes')
  await expect(page.getByRole('button', { name: 'Copy this week' })).toBeEnabled()
})

test("T10.01 a removed client's past note still shows under its name", async ({ page }) => {
  await page.goto(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('region', { name: 'Hooli Old' })).toHaveCount(0)
  await page.getByRole('button', { name: /^Previous weeks/ }).click()
  const weeks = page.getByRole('button', { name: /^\w{3}, \w{3} \d+ – \w{3}, \w{3} \d+ · \d+ notes?$/ })
  await expect(weeks).toHaveCount(2)
  await expect(weeks.first()).toContainText('· 2 notes')
  await weeks.first().click()
  await expect(page.getByRole('region', { name: 'Initech' }).filter({ hasText: 'Confirmed the new billing contact.' })).toHaveCount(1)
  await weeks.last().click()
  await expect(page.getByRole('region', { name: 'Hooli Old' })).toContainText('Account closed, final invoice sent.')
})

test('T10.01 with no clients the page says No clients yet', async ({ page }) => {
  await page.goto(`${empty.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add client' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy this week' })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Previous weeks/ })).toHaveCount(0)
})
