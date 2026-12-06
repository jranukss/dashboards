/**
 * `npm run app`: starts the built app, building it first when `out/` is missing or older than the
 * code it was built from (T14.02). A second `npm run app` while the app runs only brings the first
 * window forward (Electron's single-instance lock), so it must not rebuild without a reason.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const SOURCES = ['electron', 'host', 'server', 'shared', 'src', 'public', 'index.html', 'package.json', 'package-lock.json', 'electron.vite.config.ts']
const BUILT = ['out/main/index.js', 'out/main/host.js', 'out/preload/preload.cjs', 'out/renderer/index.html', 'out/renderer/electron/startup/index.html']

/** The newest modification time under `entry` (a file or a folder), in ms; 0 when it does not exist. Tests do not count. */
function newest(entry) {
  const stat = statSync(entry, { throwIfNoEntry: false })
  if (!stat) return 0
  if (!stat.isDirectory()) return stat.mtimeMs
  return Math.max(0, ...readdirSync(entry).filter((name) => !name.endsWith('.test.ts') && !name.endsWith('.test.tsx')).map((name) => newest(path.join(entry, name))))
}

const FLAVOUR_FILE = 'out/.flavour'

/** Which bundle this run wants: the app specs bundle the scripted fake SDK (CC_BUNDLE_FAKE_SDK=1), `npm run app` and the packager do not. */
const wantedFlavour = () => (process.env.CC_BUNDLE_FAKE_SDK === '1' ? 'fake-sdk' : 'plain')

/** The flavour out/ was built with; a bundle with no record (built by `dist:win` or `app:build`) is plain. */
const builtFlavour = (root) => (existsSync(path.join(root, FLAVOUR_FILE)) ? readFileSync(path.join(root, FLAVOUR_FILE), 'utf8').trim() : 'plain')

/** True when a built file is missing, the bundle has a different flavour than wanted, or any source is newer than the oldest built file. */
export function needsBuild(root) {
  const built = BUILT.map((file) => path.join(root, file))
  if (!built.every((file) => existsSync(file))) return true
  if (builtFlavour(root) !== wantedFlavour()) return true
  const builtAt = Math.min(...built.map((file) => statSync(file).mtimeMs))
  return Math.max(...SOURCES.map((entry) => newest(path.join(root, entry)))) > builtAt
}

function run(command, args, root, env = process.env) {
  const { status } = spawnSync(command, args, { cwd: root, stdio: 'inherit', env })
  if (status !== 0) process.exit(status ?? 1)
}

/** Builds out/ with electron-vite when `needsBuild` says it is missing, stale or of another flavour. `npm run e2e:app` uses it too (T14.03). */
export function buildIfStale(root) {
  if (!needsBuild(root)) return
  run(process.execPath, [path.join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js'), 'build'], root)
  writeFileSync(path.join(root, FLAVOUR_FILE), wantedFlavour())
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(import.meta.dirname, '..')
  const nodeRequire = createRequire(import.meta.url)
  buildIfStale(root)
  // ELECTRON_RUN_AS_NODE would make Electron behave as plain Node.
  const { ELECTRON_RUN_AS_NODE: _ignored, ...env } = process.env
  run(nodeRequire('electron'), ['.'], root, env)
}
