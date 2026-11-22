import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { FIXTURE_CWD, NEEDS_INPUT, projectDirName } from './claude-lines.mjs'
import { FIXTURES_DIR, removeSandbox, STALLED_TRANSCRIPT, tempFolder, withFixtureEnv } from './sandbox.ts'

// These tests start child processes, which a busy Windows machine can take longer than 5 s to start (T01.13).
vi.setConfig({ testTimeout: 20_000 })

const filesUnder = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
const transcriptsDir = path.join(FIXTURES_DIR, 'claude-home', 'projects', projectDirName(FIXTURE_CWD))
const raw = (id: string) => readFileSync(path.join(transcriptsDir, `${id}.jsonl`), 'utf8')
const lines = (id: string) =>
  raw(id)
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
const assistantContent = (id: string) => lines(id).filter((l) => l.type === 'assistant').flatMap((l) => l.message.content)
const lastText = (id: string) => assistantContent(id).filter((c) => c.type === 'text').at(-1)?.text as string
const lastLine = (id: string) => lines(id).at(-1)

describe('fixture transcripts', () => {
  it('every line of every transcript parses, except the half-written last line', () => {
    const files = filesUnder(path.join(FIXTURES_DIR, 'claude-home', 'projects')).filter((f) => f.endsWith('.jsonl'))
    expect(files.map((f) => path.basename(f, '.jsonl')).sort()).toEqual(['7b1d2f64-3c0a-4e8b-9a51-2d6f0c4e8a11', 'fx-asked', 'fx-desktop-stalled', 'fx-finished', 'fx-half-written', 'fx-needs-input', 'fx-working'])
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      const half = path.basename(file) === 'fx-half-written.jsonl'
      expect(text.endsWith('\n'), file).toBe(!half)
      const all = text.split('\n').filter(Boolean)
      const complete = half ? all.slice(0, -1) : all
      for (const line of complete) expect(() => JSON.parse(line), `${file}: ${line.slice(0, 80)}`).not.toThrow()
      if (half) expect(() => JSON.parse(all.at(-1)!)).toThrow()
    }
  })

  it('each transcript is in the state its name says', () => {
    expect(lastLine('fx-working').message.content.at(-1).type).toBe('tool_use')
    expect(lastText('fx-asked')).toMatch(/\?$/)
    expect(lastText('fx-asked').length).toBeGreaterThanOrEqual(2000)
    expect(lastText('fx-needs-input').endsWith(NEEDS_INPUT)).toBe(true)
    expect(lastLine('fx-finished')).toMatchObject({ type: 'assistant', message: { stop_reason: 'end_turn' } })
    expect(lastText('fx-finished')).not.toMatch(/\?$/)
    expect(lastLine('fx-desktop-stalled')).toMatchObject({ entrypoint: 'claude-desktop', message: { stop_reason: 'tool_use' } })
    for (const id of ['fx-asked', 'fx-finished', 'fx-desktop-stalled']) expect(lines(id).filter((l) => l.uuid).every((l) => l.entrypoint === 'claude-desktop'), id).toBe(true)
    for (const id of ['fx-working', 'fx-needs-input']) expect(lines(id).filter((l) => l.uuid).every((l) => l.entrypoint === 'sdk-cli'), id).toBe(true)
  })

  it('each line names its session and folder, and chains to the line before', () => {
    for (const id of ['fx-asked', 'fx-desktop-stalled', 'fx-finished', 'fx-needs-input', 'fx-working']) {
      const chained = lines(id).filter((l) => l.uuid)
      chained.forEach((l, i) => {
        expect(l).toMatchObject({ sessionId: id, cwd: FIXTURE_CWD })
        expect(l.parentUuid).toBe(i === 0 ? null : chained[i - 1].uuid)
      })
    }
  })
})

describe('other fixtures', () => {
  it('every fixture path is at most 150 characters from command-center/, so worktree and temp copies stay under MAX_PATH', () => {
    const appRoot = path.resolve(FIXTURES_DIR, '../..')
    const tooLong = filesUnder(FIXTURES_DIR)
      .map((f) => path.relative(appRoot, f))
      .filter((f) => f.length > 150)
    expect(tooLong).toEqual([])
  })

  it('the live registry has one entry for the runner and one stale pid', () => {
    const sessions = path.join(FIXTURES_DIR, 'claude-home', 'sessions')
    const live = JSON.parse(readFileSync(path.join(sessions, 'live.json'), 'utf8'))
    const stale = JSON.parse(readFileSync(path.join(sessions, '999999.json'), 'utf8'))
    expect(live).toMatchObject({ pid: 0, sessionId: 'fx-half-written', cwd: FIXTURE_CWD, status: 'busy' })
    expect(stale).toMatchObject({ pid: 999999, cwd: FIXTURE_CWD })
  })

  it('desktop records, classic and Microsoft Store, have the fields the linker reads', () => {
    const records = filesUnder(path.join(FIXTURES_DIR, 'desktop')).filter((f) => /local_[0-9a-f-]{36}\.json$/.test(f))
    expect(records.filter((f) => f.includes(`${path.sep}classic${path.sep}`))).toHaveLength(3)
    expect(records.filter((f) => /[\\/]msix[\\/]Packages[\\/]Claude_[^\\/]+[\\/]LocalCache[\\/]Roaming[\\/]Claude[\\/]claude-code-sessions[\\/]/.test(f))).toHaveLength(1)
    for (const file of records) {
      const record = JSON.parse(readFileSync(file, 'utf8'))
      expect(record.sessionId).toBe(path.basename(file, '.json'))
      expect(record).toMatchObject({ cwd: FIXTURE_CWD, createdAt: expect.any(Number), cliSessionId: expect.stringMatching(/^fx-/) })
    }
  })

  it('settings files: three parse, invalid does not, and only with-cc-hooks has Command Center hooks', () => {
    const read = (name: string) => readFileSync(path.join(FIXTURES_DIR, 'settings-json', `${name}.json`), 'utf8')
    expect(() => JSON.parse(read('invalid'))).toThrow()
    expect(JSON.parse(read('none')).hooks).toBeUndefined()
    expect(read('valid-with-user-hooks')).not.toContain('--command-center-hook')
    const cc = JSON.parse(read('with-cc-hooks')).hooks
    for (const event of ['SessionStart', 'Stop', 'Notification', 'UserPromptSubmit']) expect(JSON.stringify(cc[event]), event).toContain('--command-center-hook')
    expect(JSON.stringify(cc.Stop)).toContain('chime.ps1')
  })

  it('the POC store has the POC-only fields the import drops or maps', () => {
    const store = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'poc-store.json'), 'utf8'))
    expect(Object.keys(store).sort()).toEqual(['git', 'ignoredFolders', 'notebooks', 'projects', 'tasks'])
    expect(store.tasks.some((t: { owner?: string }) => t.owner)).toBe(true)
    expect(store.tasks.some((t: { status: string }) => t.status === 'in_progress')).toBe(true)
    expect(store.tasks.some((t: { chat?: unknown }) => t.chat)).toBe(true)
    expect(store.tasks.some((t: { session?: { real?: boolean } }) => t.session?.real)).toBe(true)
    expect(Object.values(store.git).some((g) => (g as { prs: unknown[] }).prs.length > 0)).toBe(true)
  })
})

describe('no real data in the fixtures (AC 5, R-Q-3)', () => {
  it('no file names Juan, his folders or his projects', () => {
    const forbidden = [/juan/i, /ramirez/i, /juanra~1/i, /countit/i, /[\\/]Users[\\/]/i, /dashboards-wt|documents[\\/]dashboards/i]
    const user = os.userInfo().username
    const own = [path.basename(import.meta.filename)]
    for (const file of filesUnder(FIXTURES_DIR).filter((f) => !own.includes(path.basename(f)))) {
      const text = readFileSync(file, 'utf8')
      for (const pattern of forbidden) expect(pattern.test(text), `${pattern} in ${file}`).toBe(false)
      expect(text.toLowerCase().includes(user.toLowerCase()), `user name in ${file}`).toBe(false)
      expect(text.toLowerCase().includes(os.homedir().toLowerCase()), `home folder in ${file}`).toBe(false)
    }
  })
})

describe('withFixtureEnv', () => {
  const fixture = withFixtureEnv()
  const temp = realpathSync.native(os.tmpdir()).toLowerCase() + path.sep
  afterAll(() => removeSandbox(fixture.root))

  it('puts every folder in the OS temp folder, by its long path', () => {
    for (const dir of [fixture.root, fixture.dataDir, fixture.claudeHome, fixture.desktop, fixture.projectDir, fixture.env.USERPROFILE, fixture.env.APPDATA, fixture.env.LOCALAPPDATA]) {
      expect(dir.toLowerCase().startsWith(temp), dir).toBe(true)
      expect(realpathSync.native(dir)).toBe(dir)
    }
    expect(fixture.projectDir).not.toContain('~')
    expect(fixture.env).toMatchObject({ CC_DATA: fixture.dataDir, CC_CLAUDE_HOME: fixture.claudeHome, CC_CLAUDE_DESKTOP: fixture.desktop, CC_CLAUDE_BIN: fixture.stub, CC_OPENER_LOG: fixture.openerLog })
  })

  it('points the copied transcripts and records at the sandbox project', () => {
    const dir = path.join(fixture.claudeHome, 'projects', projectDirName(fixture.projectDir))
    const working = readFileSync(path.join(dir, 'fx-working.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    expect(working.filter((l) => l.uuid).every((l) => l.cwd === fixture.projectDir)).toBe(true)
    const records = filesUnder(fixture.desktop).filter((f) => f.endsWith('.json'))
    expect(records.every((f) => JSON.parse(readFileSync(f, 'utf8')).cwd === fixture.projectDir)).toBe(true)
    for (const file of filesUnder(fixture.claudeHome).concat(filesUnder(path.join(fixture.root, 'desktop')))) expect(readFileSync(file, 'utf8'), file).not.toContain('fixtures\\\\playground')
  })

  it('makes the live registry entry this process, and the stalled transcript 10 minutes old', () => {
    const sessions = path.join(fixture.claudeHome, 'sessions')
    expect(readdirSync(sessions).sort()).toEqual([`${process.pid}.json`, '999999.json'].sort())
    expect(JSON.parse(readFileSync(path.join(sessions, `${process.pid}.json`), 'utf8')).pid).toBe(process.pid)
    const stalled = path.join(fixture.claudeHome, 'projects', projectDirName(fixture.projectDir), `${STALLED_TRANSCRIPT}.jsonl`)
    expect(Date.now() - statSync(stalled).mtimeMs).toBeGreaterThan(9 * 60_000)
  })

  it('given the folder it filled, returns the same copy without copying again', () => {
    expect(withFixtureEnv(fixture.root)).toEqual(fixture)
  })
})

describe('fixture:sim', () => {
  const fixture = withFixtureEnv()
  const envFile = path.join(fixture.root, 'env.json')
  writeFileSync(envFile, JSON.stringify({ claudeHome: fixture.claudeHome }))
  afterAll(() => removeSandbox(fixture.root))
  const sim = (...args: string[]) => spawnSync(process.execPath, [path.join(FIXTURES_DIR, 'sim.mjs'), ...args], { env: { ...process.env, CC_FIXTURE_ENV: envFile }, encoding: 'utf8' })
  const copy = (id: string) => path.join(fixture.claudeHome, 'projects', projectDirName(fixture.projectDir), `${id}.jsonl`)
  const last = (id: string) => JSON.parse(readFileSync(copy(id), 'utf8').trim().split('\n').at(-1)!)

  it('ask appends a question to the temp copy only', () => {
    const before = raw('fx-working')
    const run = sim('fx-working', 'ask')
    expect(run.status, run.stderr).toBe(0)
    expect(last('fx-working')).toMatchObject({ type: 'assistant', sessionId: 'fx-working', cwd: fixture.projectDir })
    expect(last('fx-working').message.content[0].text).toMatch(/\?$/)
    expect(raw('fx-working')).toBe(before)
  })

  it('work, needs-input, finish and stall each leave the transcript in that state', () => {
    expect(sim('fx-finished', 'work').status).toBe(0)
    expect(last('fx-finished').message.stop_reason).toBe('tool_use')
    expect(sim('fx-working', 'needs-input').status).toBe(0)
    expect(last('fx-working').message.content[0].text.endsWith(NEEDS_INPUT)).toBe(true)
    expect(sim('fx-asked', 'finish').status).toBe(0)
    expect(last('fx-asked').message.stop_reason).toBe('end_turn')
    expect(sim('fx-needs-input', 'stall').status).toBe(0)
    expect(Date.now() - statSync(copy('fx-needs-input')).mtimeMs).toBeGreaterThan(9 * 60_000)
  })

  it('continues a half-written transcript on a new line', () => {
    expect(sim('fx-half-written', 'finish').status).toBe(0)
    expect(last('fx-half-written').message.stop_reason).toBe('end_turn')
  })

  it('refuses an unknown transcript, a bad kind, and a Claude home outside the temp folder', () => {
    expect(sim('fx-nope', 'ask').stderr).toMatch(/no transcript fx-nope/)
    expect(sim('fx-working', 'dance').status).toBe(1)
    const outside = path.join(tempFolder('cc-sim-'), 'env.json')
    writeFileSync(outside, JSON.stringify({ claudeHome: FIXTURES_DIR + path.sep + 'claude-home' }))
    const run = spawnSync(process.execPath, [path.join(FIXTURES_DIR, 'sim.mjs'), 'fx-working', 'ask'], { env: { ...process.env, CC_FIXTURE_ENV: outside }, encoding: 'utf8' })
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(/inside/)
    removeSandbox(path.dirname(outside))
  })
})
