/**
 * Fresh temp copies of the fixture Claude folders, and the environment that points a server at them
 * (R-Q-3, ADR-011). Nothing here reads or writes the real data folder, ~/.claude, %APPDATA%\Claude or
 * project folders: the home and app-data variables point at an empty temp folder too.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FIXTURE_CWD, projectDirName } from './claude-lines.mjs'

export const FIXTURES_DIR = import.meta.dirname
export const STUB_CLAUDE = path.join(FIXTURES_DIR, 'stub-claude.mjs')
/** The transcript whose session went quiet mid-step in the desktop app; the sandbox makes it look 10 minutes old. */
export const STALLED_TRANSCRIPT = 'fx-desktop-stalled'
const STALLED_AGE_MS = 10 * 60_000
const MARKER = 'fixture-env.json'

export interface FixtureEnv {
  /** The temp folder that holds everything below. */
  root: string
  /** `CC_DATA`: empty until the app saves. */
  dataDir: string
  /** `CC_CLAUDE_HOME`: the copy of `claude-home/`. */
  claudeHome: string
  /** `CC_CLAUDE_DESKTOP`: the classic desktop data folder in the copy of `desktop/`. */
  desktop: string
  /** The copy of `desktop/msix/`, to use as `LOCALAPPDATA` for the Microsoft Store layout. */
  msixLocalAppData: string
  /** `CC_OPENER_LOG`: where the opener records what it would have opened. */
  openerLog: string
  /** The sandbox project folder every fixture transcript and desktop record works in. */
  projectDir: string
  /** `CC_CLAUDE_BIN`. */
  stub: string
  /** The variables to start a server with (no `CC_PORT`; the caller picks the port). */
  env: Record<string, string>
}

/** A new folder in the OS temp folder, by its full name: Windows may hand out the temp folder as an 8.3 short path (`ABCDEF~1`). */
export function tempFolder(prefix: string): string {
  return realpathSync.native(mkdtempSync(path.join(os.tmpdir(), prefix)))
}

const SANDBOX_ROOT = path.join(FIXTURES_DIR, '..', '..', 'test-results', 'sandbox')

/**
 * A new folder under `test-results/sandbox/` (git-ignored, outside the OS temp folder). Use it where a
 * test needs a folder the real classifier accepts as a project, which anything under %TEMP% is not (R-PROJ-2).
 */
export function makeSandbox(prefix: string): string {
  mkdirSync(SANDBOX_ROOT, { recursive: true })
  return realpathSync.native(mkdtempSync(path.join(SANDBOX_ROOT, `${prefix}-`)))
}

/**
 * Deletes a test folder, retrying while Windows, an antivirus or the search indexer still holds a file in it.
 * A folder that cannot be deleted is left behind with a warning: it is under temp or `test-results/`, and
 * it must not fail the run.
 */
export function removeSandbox(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  } catch (err) {
    console.warn(`could not remove test folder ${dir}: ${(err as Error).message}`)
  }
}

/** A project folder with a long path and a space in its name, inside `root`. */
export function makeSandboxProject(root: string = tempFolder('cc-sandbox-')): string {
  const dir = path.join(root, 'Fixture Playground Project')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'README.md'), '# Playground\n\nA sandbox project.\n')
  return realpathSync.native(dir)
}

/**
 * Copies the fixtures into `root` (a new temp folder when omitted) and returns their paths and the
 * server environment. Calling it again with a `root` it already filled returns the same folders
 * without copying, so Playwright's workers share the runner's copy.
 */
export function withFixtureEnv(root?: string): FixtureEnv {
  if (root && existsSync(path.join(root, MARKER))) return JSON.parse(readFileSync(path.join(root, MARKER), 'utf8')) as FixtureEnv
  if (root) mkdirSync(root, { recursive: true })
  root = root ? realpathSync.native(root) : tempFolder('cc-fixtures-')
  const claudeHome = path.join(root, 'claude-home')
  const desktopRoot = path.join(root, 'desktop')
  const home = path.join(root, 'home')
  const dataDir = path.join(root, 'data')
  const openerLog = path.join(root, 'opener.log')
  const projectDir = makeSandboxProject(root)
  cpSync(path.join(FIXTURES_DIR, 'claude-home'), claudeHome, { recursive: true })
  cpSync(path.join(FIXTURES_DIR, 'desktop'), desktopRoot, { recursive: true })
  for (const dir of [home, dataDir]) mkdirSync(dir, { recursive: true })
  writeFileSync(openerLog, '')

  // The fixtures name a placeholder folder; point them at the sandbox project instead.
  const escaped = (p: string) => JSON.stringify(p).slice(1, -1)
  for (const file of filesUnder(claudeHome).concat(filesUnder(desktopRoot))) {
    const text = readFileSync(file, 'utf8')
    if (text.includes(escaped(FIXTURE_CWD))) writeFileSync(file, text.replaceAll(escaped(FIXTURE_CWD), escaped(projectDir)))
  }
  renameSync(path.join(claudeHome, 'projects', projectDirName(FIXTURE_CWD)), path.join(claudeHome, 'projects', projectDirName(projectDir)))

  // The live registry entry belongs to this process, so it stays live for as long as the run does.
  const sessions = path.join(claudeHome, 'sessions')
  const live = JSON.parse(readFileSync(path.join(sessions, 'live.json'), 'utf8')) as { pid: number }
  writeFileSync(path.join(sessions, `${process.pid}.json`), JSON.stringify({ ...live, pid: process.pid }, null, 2) + '\n')
  rmSync(path.join(sessions, 'live.json'))

  const stalled = new Date(Date.now() - STALLED_AGE_MS)
  utimesSync(path.join(claudeHome, 'projects', projectDirName(projectDir), `${STALLED_TRANSCRIPT}.jsonl`), stalled, stalled)

  const desktop = path.join(desktopRoot, 'classic', 'Claude')
  const fixture: FixtureEnv = {
    root,
    dataDir,
    claudeHome,
    desktop,
    msixLocalAppData: path.join(desktopRoot, 'msix'),
    openerLog,
    projectDir,
    stub: STUB_CLAUDE,
    env: {
      CC_DATA: dataDir,
      CC_CLAUDE_HOME: claudeHome,
      CC_CLAUDE_DESKTOP: desktop,
      CC_CLAUDE_BIN: STUB_CLAUDE,
      CC_OPENER_LOG: openerLog,
      CLAUDE_CONFIG_DIR: '',
      USERPROFILE: home,
      HOME: home,
      APPDATA: home,
      LOCALAPPDATA: home,
    },
  }
  writeFileSync(path.join(root, MARKER), JSON.stringify(fixture, null, 2) + '\n')
  return fixture
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
}
