import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { removeSandbox, STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { project, store as buildStore, task } from '../../tests/store-builders.ts'
import type { ClaudeContext } from '../claude/cli.ts'
import { PARSE_TIMEOUT_MS, parseCommand, UNREACHABLE } from './parse.ts'
import type { ParseDeps } from './parse.ts'

// These tests start child processes, which a busy Windows machine can take longer than 5 s to start (T01.13).
vi.setConfig({ testTimeout: 20_000 })

const scripts = mkdtempSync(path.join(os.tmpdir(), 'cc-parse-scripts-'))
afterAll(() => removeSandbox(scripts))

// Saturday 17 October 2026, as in the ticket.
const SATURDAY = new Date(2026, 9, 17, 10, 0)

let home = ''
let dataDir = ''
let deps: ParseDeps
let data: Store
beforeEach(() => {
  home = tempFolder('cc-parse-home-')
  dataDir = tempFolder('cc-parse-data-')
  data = buildStore(
    [project('p-dashboards', { name: 'Dashboards' }), project('p-oldsite', { name: 'Old site', closedAt: 1 })],
    [task({ id: 't-cal', title: 'Hook up calendar', projectId: 'p-dashboards' }), task({ id: 't-done', title: 'Shipped', status: 'done' }), task({ id: 't-old', title: 'Old', projectId: 'p-oldsite' })],
  )
  const claude: ClaudeContext = { bin: STUB_CLAUDE, dataDir, env: { ...process.env, CC_CLAUDE_HOME: home } }
  deps = { store: data, claude, cwd: dataDir, now: SATURDAY }
  return () => {
    for (const dir of [home, dataDir]) removeSandbox(dir)
  }
})

const reply = (answer: unknown, text = 'x') => parseCommand({ text: `${text} #reply:${JSON.stringify(answer)}` }, deps)

/** A stand-in `claude` that records its arguments and stdin, then answers with `body`. */
function script(name: string, body: string): string {
  const file = path.join(scripts, `${name}.mjs`)
  writeFileSync(file, `import { readFileSync, writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(file + '.args')}, JSON.stringify({ args: process.argv.slice(2), stdin: readFileSync(0, 'utf8') }))\n${body}`)
  return file
}
const recorded = (file: string): { args: string[]; stdin: string } => JSON.parse(readFileSync(file + '.args', 'utf8'))
const answering = (output: unknown) => `console.log(JSON.stringify({ type: 'result', is_error: false, result: '', structured_output: ${JSON.stringify(output)} }))`

describe('parseCommand', () => {
  it('T11.01 resolves the Dashboards example to its fields', async () => {
    const out = await reply({ action: 'add_task', title: 'Hook up calendar', projectId: 'p-dashboards', due: '2026-10-23' }, 'add a task to Dashboards: hook up calendar, due Friday')
    expect(out).toEqual({ result: 'proposal', proposal: { action: 'add_task', title: 'Hook up calendar', projectId: 'p-dashboards', due: '2026-10-23' } })
  })

  it('T11.01 never returns a project id that does not exist', async () => {
    expect(await reply({ action: 'add_task', title: 'A', projectId: 'p-ghost' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'open', target: 'p-ghost' })).toEqual({ result: 'not-understood' })
  })

  it('T11.03 archived id from Claude comes back with its id and name', async () => {
    expect(await reply({ action: 'add_task', title: 'Fix footer', projectId: 'p-oldsite', due: '2026-10-23' })).toEqual({ result: 'archived', projectId: 'p-oldsite', projectName: 'Old site' })
    expect(await reply({ action: 'open', target: 'p-oldsite' })).toEqual({ result: 'archived', projectId: 'p-oldsite', projectName: 'Old site' })
  })

  it('T11.03 not understood + archived name in the text gives the marker', async () => {
    const marker = { result: 'archived', projectId: 'p-oldsite', projectName: 'Old site' }
    const no = { understood: false, hint: '?' }
    expect(await reply(no, 'add a task to the old site: fix footer')).toEqual(marker)
    expect(await reply(no, 'ADD A TASK TO OLD SITE')).toEqual(marker)
    expect(await reply({ action: 'add_task', title: 'Fix footer' }, 'add a task to the old site')).toEqual(marker)
    expect(await reply(no, 'open the old site.')).toEqual(marker)
    expect(await reply(no, 'add a task to the old sites')).toEqual({ result: 'not-understood', hint: '?' })
    expect(await reply(no, 'hello')).toEqual({ result: 'not-understood', hint: '?' })
  })

  it('T11.03 same-name archived projects: the most recently archived wins', async () => {
    data.projects.push(project('p-oldsite-2', { name: 'Old site', closedAt: 5 }), project('p-oldsite-0', { name: 'Old site', closedAt: 3 }))
    expect(await reply({ understood: false }, 'add a task to the old site')).toEqual({ result: 'archived', projectId: 'p-oldsite-2', projectName: 'Old site' })
  })

  it('T11.03 unknown id: not understood, no id anywhere in the result', async () => {
    const out = await reply({ action: 'add_task', title: 'A', projectId: 'p-nope' })
    expect(out).toEqual({ result: 'not-understood' })
    expect(JSON.stringify(out)).not.toContain('p-nope')
  })

  it('T11.03 understood proposal on an active project is never replaced', async () => {
    const out = await reply({ action: 'add_task', title: 'A', projectId: 'p-dashboards' }, 'add a task to Dashboards, not the old site')
    expect(out).toEqual({ result: 'proposal', proposal: { action: 'add_task', title: 'A', projectId: 'p-dashboards' } })
  })

  it('T11.03 an active project whose name contains the archived one is not mistaken for it', async () => {
    data.projects.push(project('p-redesign', { name: 'Old site redesign' }))
    expect(await reply({ understood: false }, 'add a task to Old Site Redesign')).toEqual({ result: 'not-understood' })
  })

  it('T11.03 an understood open on a page or an active project is never replaced', async () => {
    const text = 'open it, not the old site'
    expect(await reply({ action: 'open', target: 'weekly' }, text)).toEqual({ result: 'proposal', proposal: { action: 'open', target: 'weekly' } })
    expect(await reply({ action: 'open', target: 'p-dashboards' }, text)).toEqual({ result: 'proposal', proposal: { action: 'open', target: 'p-dashboards' } })
  })

  it('T11.03 an active longer name that is not in the text does not hide the archived one', async () => {
    data.projects.push(project('p-redesign', { name: 'Old site redesign' }))
    expect(await reply({ understood: false }, 'add a task to the old site')).toEqual({ result: 'archived', projectId: 'p-oldsite', projectName: 'Old site' })
  })

  it('T11.03 prompt has no archived names, ids or tasks', async () => {
    const bin = script('prompt', answering({ understood: false }))
    await parseCommand({ text: 'hello' }, { ...deps, claude: { ...deps.claude, bin } })
    const { stdin } = recorded(bin)
    for (const hidden of ['p-oldsite', 'Old site', 't-old']) expect(stdin).not.toContain(hidden)
  })

  it("T11.01 says Couldn't reach Claude when Claude gives no answer in time", async () => {
    expect(PARSE_TIMEOUT_MS).toBe(20_000)
    const bin = script('silent', 'setInterval(() => {}, 60_000)')
    const out = await parseCommand({ text: 'add a task' }, { ...deps, claude: { ...deps.claude, bin }, timeoutMs: 300 })
    expect(out).toMatchObject({ result: 'unreachable', message: UNREACHABLE })
  })

  it("T11.01 says Couldn't reach Claude, with the reason, when the call fails", async () => {
    const out = await parseCommand({ text: 'x #scenario:error' }, deps)
    expect(out).toMatchObject({ result: 'unreachable', message: UNREACHABLE })
  })

  it('T11.01 has no owner field in the proposal', async () => {
    const out = await reply({ action: 'add_task', title: 'Fix the build', owner: 'claude', assignee: 'Claude', for: 'Claude' }, 'add a task for Claude: fix the build')
    expect(out).toEqual({ result: 'proposal', proposal: { action: 'add_task', title: 'Fix the build' } })
  })

  it('T11.01 passes the lean flags, the schema and the Settings model', async () => {
    data.settings.assistantModel = 'haiku'
    const bin = script('args', answering({ understood: false, hint: 'nope' }))
    const out = await parseCommand({ text: 'hello', currentProjectId: 'p-dashboards' }, { ...deps, claude: { ...deps.claude, bin } })
    expect(out).toEqual({ result: 'not-understood', hint: 'nope' })
    const { args, stdin } = recorded(bin)
    expect(args).toEqual(expect.arrayContaining(['--strict-mcp-config', '--disable-slash-commands', '--json-schema', '--system-prompt-file']))
    expect(args[args.indexOf('--model') + 1]).toBe('haiku')
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1]!).properties.action.enum).toHaveLength(7)
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    expect(stdin).toContain('Today is Saturday 2026-10-17')
    expect(stdin).toContain('"id":"p-dashboards","name":"Dashboards"')
    expect(stdin).toContain('{"id":"t-cal","title":"Hook up calendar","project":"Dashboards"}')
  })

  it('T11.01 offers neither archived projects, their tasks nor done tasks', async () => {
    const bin = script('lists', answering({ understood: false }))
    await parseCommand({ text: 'hello' }, { ...deps, claude: { ...deps.claude, bin } })
    const { stdin } = recorded(bin)
    expect(stdin).not.toContain('p-oldsite')
    expect(stdin).not.toContain('t-old')
    expect(stdin).not.toContain('t-done')
  })

  it('T11.01 keeps only known open task ids, at most five', async () => {
    data.tasks.push(...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => task({ id: `t-${id}`, title: id })))
    const ids = ['t-ghost', 't-done', 't-old', 't-cal', 't-cal', 't-a', 't-b', 't-c', 't-d', 't-e', 't-f']
    const out = await reply({ action: 'start_in_claude', taskIds: ids })
    expect(out).toEqual({ result: 'proposal', proposal: { action: 'start_in_claude', taskIds: ['t-cal', 't-a', 't-b', 't-c', 't-d'] } })
    expect(await reply({ action: 'move', status: 'done', taskIds: ['t-ghost'] })).toEqual({ result: 'not-understood' })
  })

  it('T11.01 checks each action for the fields it needs', async () => {
    expect(await reply({ action: 'move', status: 'done', taskIds: ['t-cal'] })).toMatchObject({ result: 'proposal', proposal: { action: 'move', status: 'done', taskIds: ['t-cal'] } })
    expect(await reply({ action: 'move', status: 'later', taskIds: ['t-cal'] })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'note', text: 'initech pushed the kickoff to nov' })).toMatchObject({ proposal: { action: 'note', text: 'initech pushed the kickoff to nov' } })
    expect(await reply({ action: 'note' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'talk_about', title: 'Pricing' })).toMatchObject({ proposal: { action: 'talk_about', title: 'Pricing' } })
    expect(await reply({ action: 'open', target: 'due' })).toMatchObject({ proposal: { action: 'open', target: 'due' } })
    expect(await reply({ action: 'open', target: 'p-dashboards' })).toMatchObject({ proposal: { action: 'open', target: 'p-dashboards' } })
    expect(await reply({ action: 'open', target: 'nowhere' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'add_task' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'delete_everything', title: 'x' })).toEqual({ result: 'not-understood' })
  })

  it('T16.05 new_session needs an active project from the list, and offers an archived one as archived', async () => {
    expect(await reply({ action: 'new_session', projectId: 'p-dashboards' })).toEqual({ result: 'proposal', proposal: { action: 'new_session', projectId: 'p-dashboards' } })
    expect(await reply({ action: 'new_session' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'new_session', projectId: 'p-ghost' })).toEqual({ result: 'not-understood' })
    expect(await reply({ action: 'new_session', projectId: 'p-oldsite' })).toMatchObject({ result: 'archived', projectId: 'p-oldsite' })
  })

  it('T11.01 drops a due date that is not a real day', async () => {
    expect(await reply({ action: 'add_task', title: 'A', due: '2026-02-30' })).toEqual({ result: 'proposal', proposal: { action: 'add_task', title: 'A' } })
  })
})
