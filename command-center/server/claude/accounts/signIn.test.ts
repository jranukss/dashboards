import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AccountSignInEvent } from '../../../shared/accounts.ts'
import type { ClaudeAccount } from '../../../shared/model.ts'
import { hostEnv } from '../../host/paths.ts'
import { isAlive, processStartTime, sameStart } from '../../host/processes.ts'
import { STUB_CLAUDE, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import { ACCOUNTS_DIR } from './homes.ts'
import { createSignIn, parseSignInLink } from './signIn.ts'
import type { SignInDeps } from './signIn.ts'

let root = ''
let claudeHome = ''
let openerLog = ''
let closers: Array<() => Promise<unknown>> = []

beforeEach(() => {
  root = tempFolder('cc-signin-')
  claudeHome = path.join(root, 'default-home')
  mkdirSync(claudeHome)
  openerLog = path.join(root, 'opener.log')
})
afterEach(async () => {
  for (const close of closers) await close()
  closers = []
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const LINK = 'https://claude.ai/oauth/authorize?code=true&client_id=fixture-client&state=fixture-state'
const dataDir = () => path.join(root, 'data')
const folders = () => (existsSync(path.join(dataDir(), ACCOUNTS_DIR)) ? readdirSync(path.join(dataDir(), ACCOUNTS_DIR)) : [])

async function setup(env: Record<string, string> = {}, over: Partial<SignInDeps> = {}, accounts: ClaudeAccount[] = []) {
  mkdirSync(dataDir(), { recursive: true })
  const data = emptyStore()
  data.settings.claudeAccounts = accounts
  const backend: StoreBackend = { load: async () => data, save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  const events: AccountSignInEvent[] = []
  const logged: string[] = []
  const host = hostEnv({ ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome, CC_OPENER_LOG: openerLog, ...env })
  const signIn = createSignIn({ store, dataDir: dataDir(), host, publish: (e) => void events.push(e), log: (m) => void logged.push(m), ...over })
  closers.push(() => signIn.close(), () => store.close())
  const until = async (state: AccountSignInEvent['state']) => {
    for (let i = 0; i < 400 && !events.some((e) => e.state === state); i++) await new Promise((resolve) => setTimeout(resolve, 25))
    const found = events.find((e) => e.state === state)
    expect(found, `no ${state} event; got ${JSON.stringify(events)}`).toBeDefined()
    return found!
  }
  return { store, events, logged, signIn, until, accounts: () => store.get().settings.claudeAccounts ?? [] }
}
const opened = () => (existsSync(openerLog) ? readFileSync(openerLog, 'utf8').trim().split('\n').map((l) => (JSON.parse(l) as { target: string }).target) : [])
const started = async (t: Awaited<ReturnType<typeof setup>>, mode: 'open' | 'copy' | 'code' = 'copy') => {
  const result = await t.signIn.start({ label: 'QA', mode })
  expect(result.ok, JSON.stringify(result)).toBe(true)
  return result as Extract<typeof result, { ok: true }>
}

describe('parseSignInLink (T21.05)', () => {
  it('T21.05 takes Claude\'s authorize link, ignores other addresses, and never a link cut short', () => {
    expect(parseSignInLink(`visit: ${LINK}\n`)).toBe(LINK)
    expect(parseSignInLink('docs at https://example.com/oauth/authorize?x=1\n')).toBeUndefined()
    expect(parseSignInLink('visit: https://claude.ai/oauth/authorize?code=true&cl')).toBeUndefined()
    expect(parseSignInLink(`\u001b[1mvisit\u001b[0m ${LINK}\r\n`)).toBe(LINK)
    expect(parseSignInLink('https://claude.com/cai/oauth/authorize?code=true\n')).toBe('https://claude.com/cai/oauth/authorize?code=true')
  })
})

describe('sign-in (T21.05)', () => {
  it('T21.05 open mode opens the link and saves the identity (AC 1)', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'ok' })
    const { attemptId, link } = await started(t, 'open')
    expect(link).toBe(LINK)
    expect(opened()).toEqual([LINK])
    await t.until('done')
    expect(t.accounts()).toEqual([expect.objectContaining({ label: 'QA', email: 'qa.person@example.test', orgId: 'org-qa-0001', orgName: 'QA Org', signedIn: 'yes', checkedAt: expect.any(Number) })])
    expect(t.events.map((e) => e.state)).toEqual(['waiting', 'done'])
    expect(t.events.every((e) => e.attemptId === attemptId)).toBe(true)
    expect(folders()).toEqual([t.accounts()[0]!.id])
    expect(existsSync(path.join(dataDir(), ACCOUNTS_DIR, t.accounts()[0]!.id, 'home', '.claude.json'))).toBe(true)
  })

  it('T21.05 copy mode never opens (AC 2)', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'ok' })
    expect((await started(t, 'copy')).link).toBe(LINK)
    await t.until('done')
    expect(opened()).toEqual([])
  })

  it('T21.05 the link is found on stderr and when it arrives in two chunks', async () => {
    for (const where of ['stderr', 'split']) {
      const t = await setup({ CC_STUB_LOGIN: 'ok', CC_STUB_LOGIN_LINK: where })
      expect((await started(t, 'copy')).link).toBe(LINK)
      await t.until('done')
      await t.signIn.close()
      rmSync(dataDir(), { recursive: true, force: true })
    }
  })

  it('T21.05 code mode writes the code to stdin and nothing else (AC 3)', async () => {
    const input = path.join(root, 'input.log')
    const t = await setup({ CC_STUB_INPUT_LOG: input })
    const { attemptId } = await started(t, 'code')
    expect(t.signIn.submitCode(attemptId, '  abc-123#state  ')).toEqual({ ok: true })
    await t.until('done')
    expect(readFileSync(input, 'utf8').trim()).toBe(Buffer.from('abc-123#state\n').toString('hex'))
    expect(t.accounts()).toHaveLength(1)
  })

  it('T21.05 a code is refused out of mode, twice, empty or not given, and a wrong one ends the attempt', async () => {
    const copy = await setup({ CC_STUB_LOGIN: 'hang' })
    const { attemptId } = await started(copy, 'copy')
    expect(copy.signIn.submitCode(attemptId, 'x')).toMatchObject({ ok: false, status: 409 })
    expect(copy.signIn.submitCode('nope', 'x')).toMatchObject({ ok: false, status: 404 })
    await copy.signIn.cancel(attemptId)

    const code = await setup({ CC_STUB_LOGIN_CODE: 'right' })
    const second = await started(code, 'code')
    expect(code.signIn.submitCode(second.attemptId, '  ')).toMatchObject({ ok: false, status: 400 })
    expect(code.signIn.submitCode(second.attemptId, 'a\nb')).toMatchObject({ ok: false, status: 400 })
    expect(code.signIn.submitCode(second.attemptId, 'wrong')).toEqual({ ok: true })
    expect(code.signIn.submitCode(second.attemptId, 'again')).toMatchObject({ ok: false, status: 409 })
    expect(await code.until('failed')).toMatchObject({ reason: 'Claude did not accept that code. Start the sign-in again.' })
    expect(folders()).toEqual([])
  })

  it('T21.05 the same email and organisation as an account Juan has ends duplicate and leaves no folder (AC 4)', async () => {
    const work: ClaudeAccount = { id: 'acc-work0001', label: 'Work', email: 'Work.Person@example.test', addedAt: 1, signedIn: 'yes' }
    const t = await setup({ CC_STUB_LOGIN: 'ok', CC_STUB_EMAIL: 'work.person@example.test' }, {}, [work])
    await started(t, 'copy')
    expect(await t.until('duplicate')).toMatchObject({ label: 'Work', reason: expect.any(String) })
    expect(t.accounts()).toEqual([work])
    expect(folders()).toEqual([])
  })

  it('T21.05 a different organisation with the same email is a new account, and System default counts as an account', async () => {
    const other: ClaudeAccount = { id: 'acc-work0001', label: 'Work', email: 'qa.person@example.test', orgId: 'org-other', addedAt: 1, signedIn: 'yes' }
    const t = await setup({ CC_STUB_LOGIN: 'ok' }, {}, [other])
    await started(t, 'copy')
    await t.until('done')
    expect(t.accounts()).toHaveLength(2)

    writeFileSync(path.join(claudeHome, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'me@example.test' } }))
    const sys = await setup({ CC_STUB_LOGIN: 'ok', CC_STUB_EMAIL: 'me@example.test' })
    await started(sys, 'copy')
    expect(await sys.until('duplicate')).toMatchObject({ label: 'System default' })
    expect(sys.accounts()).toEqual([])
  })

  it('T21.05 cancel ends the claude process tree, deletes the home and says cancelled (AC 5)', async () => {
    const pids = path.join(root, 'child.pid')
    const t = await setup({ CC_STUB_LOGIN: 'hang', CC_STUB_CHILD_PID_FILE: pids })
    const { attemptId } = await started(t, 'copy')
    for (let i = 0; i < 100 && !existsSync(`${pids}.parent`); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    const alive = [Number(readFileSync(pids, 'utf8')), Number(readFileSync(`${pids}.parent`, 'utf8'))]
    const startedAt = await Promise.all(alive.map((pid) => processStartTime(pid)))
    expect(startedAt.every((at) => at !== undefined)).toBe(true)
    expect(folders()).toHaveLength(1)

    expect(await t.signIn.cancel(attemptId)).toEqual({ ok: true })
    expect(t.events.at(-1)).toMatchObject({ state: 'cancelled' })
    for (const [i, pid] of alive.entries()) expect(isAlive(pid) && sameStart(startedAt[i]!, await processStartTime(pid)), `pid ${pid}`).toBe(false)
    expect(folders()).toEqual([])
    expect(t.accounts()).toEqual([])
    expect(await t.signIn.cancel(attemptId)).toMatchObject({ ok: false, status: 404 })
  })

  it('T21.05 a sign-in nobody finishes times out, with the process tree gone (AC 6)', async () => {
    const pids = path.join(root, 'child.pid')
    const t = await setup({ CC_STUB_LOGIN: 'hang', CC_STUB_CHILD_PID_FILE: pids }, { timeoutMs: 1500 })
    await started(t, 'copy')
    for (let i = 0; i < 100 && !existsSync(`${pids}.parent`); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    const pid = Number(readFileSync(`${pids}.parent`, 'utf8'))
    const at = await processStartTime(pid)
    expect(await t.until('timed-out')).toMatchObject({ reason: 'Claude sign-in took too long to finish.' })
    expect(isAlive(pid) && sameStart(at!, await processStartTime(pid))).toBe(false)
    expect(folders()).toEqual([])
  })

  it('T21.05 a second sign-in while one is waiting is refused, also when both start together (AC 8)', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'hang' })
    const [a, b] = await Promise.all([t.signIn.start({ label: 'A', mode: 'copy' }), t.signIn.start({ label: 'B', mode: 'copy' })])
    expect([a.ok, b.ok].sort()).toEqual([false, true])
    expect([a, b].find((r) => !r.ok)).toMatchObject({ status: 409, error: expect.stringContaining('already waiting') })
    expect(folders()).toHaveLength(1)
    const first = [a, b].find((r) => r.ok) as Extract<typeof a, { ok: true }>
    expect(await t.signIn.start({ label: 'C', mode: 'open' })).toMatchObject({ ok: false, status: 409 })
    await t.signIn.cancel(first.attemptId)
    expect(await t.signIn.start({ label: 'D', mode: 'copy' })).toMatchObject({ ok: true })
  })

  it('T21.05 copy mode with no link fails with a reason, at once, not after ten minutes', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'hang', CC_STUB_LOGIN_LINK: 'none' }, { linkWaitMs: 300 })
    expect(await t.signIn.start({ label: 'QA', mode: 'copy' })).toMatchObject({ ok: false, status: 502, error: expect.stringContaining('did not show a sign-in link') })
    expect(await t.until('failed')).toMatchObject({ reason: expect.stringContaining('link') })
    expect(folders()).toEqual([])
  })

  it('T21.05 open mode with no link keeps waiting: the CLI may have opened the browser itself', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'ok', CC_STUB_LOGIN_LINK: 'none' }, { linkWaitMs: 200 })
    const result = await started(t, 'open')
    expect(result.link).toBeUndefined()
    await t.until('done')
    expect(opened()).toEqual([])
  })

  it('T21.05 a login that fails ends failed and leaves no folder', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'fail' })
    await t.signIn.start({ label: 'QA', mode: 'copy' }).catch(() => undefined)
    expect(await t.until('failed')).toMatchObject({ reason: expect.any(String) })
    expect(JSON.stringify(t.events)).not.toContain('fixture error')
    expect(folders()).toEqual([])
    expect(t.accounts()).toEqual([])
  })

  it('T21.05 refuses a label or mode it cannot use, and a machine without claude', async () => {
    const t = await setup()
    for (const label of [undefined, '', '   ', 'x'.repeat(61), 'a\nb', 7]) expect(await t.signIn.start({ label, mode: 'copy' })).toMatchObject({ ok: false, status: 400 })
    expect(await t.signIn.start({ label: 'QA', mode: 'paste' })).toMatchObject({ ok: false, status: 400 })
    const none = await setup({ CC_CLAUDE_BIN: path.join(root, 'nope.mjs') })
    expect(await none.signIn.start({ label: 'QA', mode: 'copy' })).toMatchObject({ ok: false, status: 409, error: expect.stringContaining('installed') })
    expect(folders()).toEqual([])
  })

  it('T21.05 a failure in the set-up after the sign-in is logged and the account stays', async () => {
    const afterSaved = async () => {
      throw new Error('provisioning broke')
    }
    const t = await setup({ CC_STUB_LOGIN: 'ok' }, { afterSaved })
    await started(t, 'copy')
    await t.until('done')
    expect(t.accounts()).toHaveLength(1)
    expect(t.logged.some((l) => l.includes('set-up after sign-in failed'))).toBe(true)
  })

  it('T21.05 the log, the events and the store carry no link, code or token text (AC 9)', async () => {
    const t = await setup({ CC_STUB_LOGIN: 'ok' })
    await started(t, 'copy')
    await t.until('done')
    const everything = [...t.logged, JSON.stringify(t.events), JSON.stringify(t.store.get())].join('\n')
    for (const secret of ['oauth/authorize', 'https://', 'client_id', 'state=', 'sk-ant', 'FIXTURE-TOKEN', 'Login successful']) expect(everything).not.toContain(secret)
    expect(t.logged.every((l) => /^sign-in acc-[0-9a-f]+: (started, Claude Code [\d.]+|waiting|done)$/.test(l)), t.logged.join('|')).toBe(true)

    const code = await setup({ CC_STUB_LOGIN_CODE: 'secret-code-9' })
    const { attemptId } = await started(code, 'code')
    code.signIn.submitCode(attemptId, 'secret-code-9')
    await code.until('done')
    expect([...code.logged, JSON.stringify(code.events), JSON.stringify(code.store.get())].join('\n')).not.toContain('secret-code-9')
  })
})
