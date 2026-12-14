// T22.01 spike: loads the scratch page, prints console errors and page errors, and optionally writes a screenshot.
//   node spike/T22.01/scratch/probe.mjs [light|dark] [shot.png] [width]
import { chromium } from '@playwright/test'

const [scheme = 'light', shot, width = '900'] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({ colorScheme: scheme, viewport: { width: Number(width), height: 700 } })
const seen = new Set()
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') {
    const text = message.text().slice(0, 900)
    if (!seen.has(text)) {
      seen.add(text)
      console.log(`console ${message.type()}: ${text}`)
    }
  }
})
page.on('pageerror', (error) => console.log(`pageerror: ${String(error.stack ?? error).slice(0, 500)}`))
await page.addInitScript(() => {
  window.addEventListener('error', (event) => console.error('ERR', event.message, event.filename, event.lineno, event.error?.stack?.slice(0, 700)))
  window.addEventListener('unhandledrejection', (event) => console.error('REJECTION', String(event.reason), event.reason?.stack?.slice(0, 700)))
})
await page.goto(`http://127.0.0.1:5291/?scheme=${scheme}`)
await page.waitForTimeout(4000)
console.log('body text:', (await page.locator('body').innerText()).slice(0, 600).replace(/\n+/g, ' | '))
if (shot) await page.screenshot({ path: shot })
await browser.close()
