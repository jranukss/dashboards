/**
 * npm run shots -- <route> [--dark] [--narrow]
 *
 * Saves a full-page screenshot of <route> to test-results/shots/<route-slug>[-dark][-narrow].png.
 * Uses the dev server on CC_PORT when one answers there, otherwise starts `npm run dev` on a free
 * port and stops it afterwards. --dark emulates the dark colour scheme; --narrow is 360x800.
 * In Windows PowerShell, quote the separator: npm run shots '--' / --dark
 */
import { chromium } from '@playwright/test'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { freePort } from './port.ts'
import { parseShotsArgs, type ShotsArgs } from './shots-args.ts'

let args: ShotsArgs
try {
  args = parseShotsArgs(process.argv.slice(2), process.env)
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
const { route, dark, narrow, slug } = args
const file = path.join(import.meta.dirname, '..', 'test-results', 'shots', `${slug}.png`)

async function answers(url: string) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}

async function waitFor(url: string, server: ChildProcess) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`The dev server exited with code ${server.exitCode}`)
    if (await answers(url)) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`The dev server did not answer at ${url} within 60 s`)
}

function startDevServer(port: number) {
  const npm = process.env.npm_execpath
  if (!npm) throw new Error('Run this through npm: npm run shots -- <route>')
  return spawn(process.execPath, [npm, 'run', 'dev', '--', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
    detached: process.platform !== 'win32',
  })
}

/** npm starts Vite as a child, so the whole process tree is stopped. */
function stop(server: ChildProcess) {
  if (server.pid === undefined || server.exitCode !== null) return Promise.resolve()
  if (process.platform === 'win32') {
    return new Promise<void>((resolve) => execFile('taskkill', ['/pid', String(server.pid), '/T', '/F'], () => resolve()))
  }
  process.kill(-server.pid, 'SIGTERM')
  return Promise.resolve()
}

const envPort = Number(process.env.CC_PORT)
const reuse = envPort > 0 && (await answers(`http://127.0.0.1:${envPort}/`))
const port = reuse ? envPort : await freePort()
const baseURL = `http://127.0.0.1:${port}`
const server = reuse ? undefined : startDevServer(port)

try {
  if (server) await waitFor(`${baseURL}/`, server)
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({
      viewport: narrow ? { width: 360, height: 800 } : { width: 1440, height: 900 },
      colorScheme: dark ? 'dark' : 'light',
    })
    const page = await context.newPage()
    // The prototype's API reads ~/.claude and writes data/; screenshots stay away from both (R-Q-3).
    await page.route('**/api/**', (r) => r.abort())
    await page.goto(new URL(route, baseURL).href, { waitUntil: 'networkidle' })
    const isDark = await page.evaluate<boolean>("matchMedia('(prefers-color-scheme: dark)').matches")
    if (isDark !== dark) throw new Error(`Expected prefers-color-scheme ${dark ? 'dark' : 'light'} in the page`)
    await mkdir(path.dirname(file), { recursive: true })
    await page.screenshot({ path: file, fullPage: true })
    console.log(file)
    console.log(`prefers-color-scheme: ${dark ? 'dark' : 'light'} (emulated and checked)`)
  } finally {
    await browser.close()
  }
} finally {
  if (server) await stop(server)
}
