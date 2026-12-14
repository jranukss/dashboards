/**
 * Fresh temp copies of the fixture Claude folders, and the environment that points a server at them
 * (R-Q-3, ADR-011). Nothing here reads or writes the real data folder, ~/.claude or
 * project folders: the home and app-data variables point at an empty temp folder too.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FIXTURE_CWD, projectDirName } from './claude-lines.mjs'

export const FIXTURES_DIR = import.meta.dirname
export const STUB_CLAUDE = path.join(FIXTURES_DIR, 'stub-claude.mjs')
const MARKER = 'fixture-env.json'

export interface FixtureEnv {
  /** The temp folder that holds everything below. */
  root: string
  /** `CC_DATA`: empty until the app saves. */
  dataDir: string
  /** `CC_CLAUDE_HOME`: the copy of `claude-home/`. */
  claudeHome: string
  /** `CC_OPENER_LOG`: where the opener records what it would have opened. */
  openerLog: string
  /** The sandbox project folder every fixture transcript works in. */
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
  const home = path.join(root, 'home')
  const dataDir = path.join(root, 'data')
  const openerLog = path.join(root, 'opener.log')
  const projectDir = makeSandboxProject(root)
  cpSync(path.join(FIXTURES_DIR, 'claude-home'), claudeHome, { recursive: true })
  for (const dir of [home, dataDir]) mkdirSync(dir, { recursive: true })
  writeFileSync(openerLog, '')

  // The fixtures name a placeholder folder; point them at the sandbox project instead.
  const escaped = (p: string) => JSON.stringify(p).slice(1, -1)
  for (const file of filesUnder(claudeHome)) {
    const text = readFileSync(file, 'utf8')
    if (text.includes(escaped(FIXTURE_CWD))) writeFileSync(file, text.replaceAll(escaped(FIXTURE_CWD), escaped(projectDir)))
  }
  renameSync(path.join(claudeHome, 'projects', projectDirName(FIXTURE_CWD)), path.join(claudeHome, 'projects', projectDirName(projectDir)))

  const fixture: FixtureEnv = {
    root,
    dataDir,
    claudeHome,
    openerLog,
    projectDir,
    stub: STUB_CLAUDE,
    env: {
      CC_DATA: dataDir,
      CC_CLAUDE_HOME: claudeHome,
      CC_CLAUDE_BIN: STUB_CLAUDE,
      CC_OPENER_LOG: openerLog,
      // The fixture accounts have no login on disk: a sign-in check at start would turn them signed out (T21.05).
      CC_ACCOUNT_CHECKS: 'off',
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
