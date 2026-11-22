/**
 * `npm run e2e:app`: builds out/ when it is missing or older than its sources (so a spec never runs a
 * stale bundle; not when `CC_APP_PATH` names a packaged build), then runs the Electron specs of tests/e2e-app with Playwright (T14.03).
 * Extra arguments go to Playwright, e.g. `npm run e2e:app -- --last-failed`.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { buildIfStale } from './app.mjs'

const root = path.resolve(import.meta.dirname, '..')
// The app specs run on the scripted fake SDK (T15.03); a plain app:build never bundles it.
process.env.CC_BUNDLE_FAKE_SDK = '1'
// A packaged build (CC_APP_PATH, T14.07) is already built.
if (!process.env.CC_APP_PATH) buildIfStale(root)
const { status } = spawnSync(process.execPath, [path.join(root, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', '-c', 'playwright.app.config.ts', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' })
process.exit(status ?? 1)
