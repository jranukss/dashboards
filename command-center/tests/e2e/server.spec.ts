import { spawn, spawnSync } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { withFixtureEnv } from '../fixtures/sandbox.ts'
import { freePort } from '../port.ts'

const appRoot = path.resolve(import.meta.dirname, '../..')
const vite = path.join(appRoot, 'node_modules', 'vite', 'bin', 'vite.js')

let server: ChildProcess | undefined
let startURL = ''

/** Builds the app and the server (no typecheck, `npm run verify` does that) and runs `node dist-server/main.js`. */
test.beforeAll(async () => {
  test.setTimeout(120_000)
  for (const args of [['build', '--logLevel', 'warn'], ['build', '--ssr', 'server/main.ts', '--outDir', 'dist-server', '--logLevel', 'warn']]) {
    const built = spawnSync(process.execPath, [vite, ...args], { cwd: appRoot, encoding: 'utf8' })
    expect(built.status, built.stderr).toBe(0)
  }
  const port = await freePort()
  server = spawn(process.execPath, ['dist-server/main.js'], { cwd: appRoot, env: { ...process.env, ...withFixtureEnv(process.env.CC_E2E_SANDBOX).env, CC_PORT: String(port) } })
  startURL = `http://127.0.0.1:${port}`
  await new Promise<void>((resolve, reject) => {
    let out = ''
    server!.stdout!.on('data', (d) => {
      out += d
      if (out.includes(`listening on ${startURL}`)) resolve()
    })
    server!.stderr!.on('data', (d) => (out += d))
    server!.on('exit', (code) => reject(new Error(`npm start server exited with ${code}: ${out}`)))
  })
})

test.afterAll(() => {
  server?.kill()
})

test('T01.02 dev and start serve the same routes', async ({ request, baseURL }) => {
  for (const route of ['/api/health', '/api/claude-projects']) {
    const dev = await request.get(`${baseURL}${route}`)
    const start = await request.get(`${startURL}${route}`)
    expect(start.status(), route).toBe(200)
    expect(dev.status(), route).toBe(start.status())
    expect(await dev.json(), route).toEqual(await start.json())
  }
  expect(await (await request.get(`${startURL}/api/health`)).json()).toEqual({ ok: true })
  // The prototype route reads ~/.claude under the sandbox's empty home (R-Q-3), so neither server finds any project.
  expect(await (await request.get(`${startURL}/api/claude-projects`)).json()).toEqual([])
})

test('T01.02 npm start loads the app', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  for (const route of ['/', '/projects/anything']) {
    const response = await page.goto(`${startURL}${route}`)
    expect(response?.status()).toBe(200)
    await expect(page).toHaveTitle('Command Center')
  }
})

test('T04.01 deep link loads assets under npm start', async ({ page }) => {
  const failed: string[] = []
  const errors: string[] = []
  page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const response = await page.goto(`${startURL}/projects/p-playground`)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Project not found' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  expect(failed).toEqual([])
  expect(errors).toEqual([])
})
