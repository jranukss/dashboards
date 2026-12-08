import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { askHello, askStop, controlPath } from '../../server/host/control.ts'
import { processStartTime } from '../../server/host/processes.ts'
import { STUB_CLAUDE, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.02: the helper dies, and nothing is left half-running. The fake SDK also starts the stub `claude` (CC_FAKE_SDK_PROCESS) for a
// session, so the helper owns a process tree. `process.kill` ends the helper abruptly, as Task Manager does.
// On Windows libuv puts every child that is not detached into a job that ends with its parent, so the stub dies with the helper
// and the sweep only has to mark the session. The sweep's kill of a tree that survived (POSIX, a detached tool process) is
// tested on a stub the test starts detached itself (crash while closed).
test.setTimeout(120_000)

const pipeOf = (app: App) => controlPath(app.dataDir, app.env)

/** The current helper's hello (pid, port); rejects while none answers. */
const hello = (app: App) => askHello(pipeOf(app), 1000)

/** Waits for a helper other than `oldPid` to answer hello and returns it. */
async function newHelper(app: App, oldPid: number, ms: number) {
  const deadline = Date.now() + ms
  for (;;) {
    const found = await hello(app).catch(() => undefined)
    if (found && found.pid !== oldPid) return found
    if (Date.now() > deadline) throw new Error(`no new helper within ${ms} ms`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/**
 * Waits for the supervisor's outcome after a helper death: a helper other than `oldPid` answers hello and the window is on that helper's
 * origin (the app has adopted it, so the next kill is a crash the supervisor counts, BUG-122), or the window shows a startup page
 * (a give-up), which fails with the page's text. Gives up 3 s before the test's own timeout, and then says what it saw (BUG-114, T19.06).
 */
async function restarted(app: App, oldPid: number) {
  const info = test.info()
  const deadline = Date.now() + info.timeout - info.duration - 3000
  let seen = 'no hello answered'
  for (;;) {
    const found = await hello(app).catch(() => undefined)
    if (found) seen = `the helper that answers is ${found.pid} on port ${found.port}`
    if (found && found.pid !== oldPid && app.page.url().startsWith(`http://127.0.0.1:${found.port}/`)) return found
    if (app.page.url().startsWith('file:')) {
      const text = await app.page.locator('body').innerText().catch(() => '')
      throw new Error(`the supervisor gave up: ${text.replace(/\s+/g, ' ').trim()}`)
    }
    if (Date.now() > deadline) throw new Error(`waited for a helper other than ${oldPid} that the window follows; ${seen}; the window is on ${app.page.url()}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

const call = (port: number, route: string, init: { method?: string; body?: object } = {}) =>
  fetch(`http://127.0.0.1:${port}${route}`, { method: init.method ?? 'GET', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined })

/** The store as the helper last saved it, read from the file (the helper saves a moment after a change). */
const savedStore = (app: App) => JSON.parse(readFileSync(path.join(app.dataDir, 'cc-store.json'), 'utf8')) as Store

/** The pid in a file the stub writes, or '' while the file is not there yet. */
const pidIn = (file: string) => {
  try {
    return readFileSync(file, 'utf8').trim()
  } catch {
    return ''
  }
}

const stateOf = async (port: number) => ((await (await call(port, '/api/state')).json()) as { store: Store }).store
const sessionIn = (store: Store, id: string) => store.sessions.find((s: ClaudeSession) => s.id === id)!
const taskIn = (store: Store, id: string) => store.tasks.find((t: Task) => t.id === id)!

/** A session working on `t-login-copy` with the stub `claude` running: its pid, the stub's tool process, and the session ids. */
async function startSlowSession(port: number, childPidFile: string) {
  const created = await call(port, '/api/sessions', { method: 'POST', body: { owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Fix the copy #scenario:slow' } })
  expect(created.status, await created.clone().text()).toBe(201)
  const { sessionId } = (await created.json()) as { sessionId: string }
  await expect
    .poll(async () => {
      const session = sessionIn(await stateOf(port), sessionId)
      return session.state === 'working' && session.pid !== undefined && session.pidStartedAt !== undefined
    })
    .toBe(true)
  await expect.poll(() => pidIn(childPidFile), { message: 'the stub started its tool process' }).toMatch(/^\d+$/)
  const session = sessionIn(await stateOf(port), sessionId)
  return { sessionId, claudeSessionId: session.claudeSessionId, pid: session.pid!, childPid: Number(pidIn(childPidFile)) }
}

/** Stops the helper on this app's pipe and waits for it, so no process outlives the test. */
async function stopCurrentHelper(app: App) {
  const current = await hello(app).catch(() => undefined)
  await askStop(pipeOf(app), 1000).catch(() => undefined)
  if (current) await waitForExit(current.pid, 5000)
}

function launchWithStub(extra: { root?: string; pipe?: string } = {}) {
  const spare = tempFolder('cc-crash-')
  const childPidFile = path.join(spare, 'child.pid')
  return launchApp({ store: 'default', ...extra, env: { CC_FAKE_SDK_PROCESS: STUB_CLAUDE, CC_STUB_CHILD_PID_FILE: childPidFile } }).then((app) => ({ app, childPidFile, spare }))
}

test('T20.02 killing the helper during a slow session: helper back, stub gone, task Waiting with the reason, next message resumes (AC 1 to AC 3)', async () => {
  const { app, childPidFile, spare } = await launchWithStub()
  try {
    const first = await startSlowSession(app.helperPort, childPidFile)
    await app.page.goto(`http://127.0.0.1:${app.helperPort}/projects/p-playground`)
    await expect(app.page.getByRole('region', { name: /^In progress/ })).toBeVisible()
    expect(isAlive(first.pid)).toBe(true)
    expect(isAlive(first.childPid)).toBe(true)
    // The helper saves a moment after a change: kill it only once the working session and its pid are in the file the sweep reads.
    await expect.poll(() => sessionIn(savedStore(app), first.sessionId).state === 'working' && sessionIn(savedStore(app), first.sessionId).pid === first.pid).toBe(true)

    const killedAt = Date.now()
    process.kill(app.helperPid)

    const next = await newHelper(app, app.helperPid, 10_000)
    const backAfter = Date.now() - killedAt
    // A new helper within 3 s (AC 1), measured from the kill to its hello.
    expect(backAfter, `the helper was back after ${backAfter} ms`).toBeLessThan(3000)

    // The sweep ran before the new helper answered: no stub tree is left, the session is stopped, the task says why.
    expect(await waitForExit(first.pid, 3000), 'the stub claude is gone').toBe(true)
    expect(await waitForExit(first.childPid, 3000), 'its tool process is gone').toBe(true)
    const store = await stateOf(next.port)
    expect(sessionIn(store, first.sessionId)).toMatchObject({ state: 'stopped' })
    expect(sessionIn(store, first.sessionId).pid).toBeUndefined()
    expect(readFileSync(path.join(app.dataDir, 'logs', 'host.log'), 'utf8')).toMatch(/sweep: stopped \d Claude process tree\(s\) and 1 session\(s\)/)
    expect(taskIn(store, 't-login-copy')).toMatchObject({ status: 'waiting', session: { appSessionId: first.sessionId, stopped: { by: 'helper-restart' } } })

    // The window follows the new helper and shows the card with the reason (C-HLP-11).
    // t-waiting, a v1 desktop question that loads as a waiting app session, is stopped by the restart too (T18.03).
    await expect(app.page.getByRole('region', { name: /^Waiting for you/ }).getByText('Stopped because the background helper restarted. Respond to continue.').first()).toBeVisible({ timeout: 15_000 })
    expect(new URL(app.page.url()).port).toBe(String(next.port))

    // The next message resumes the same Claude session (AC 3).
    expect((await call(next.port, `/api/sessions/${first.sessionId}/send`, { method: 'POST', body: { text: 'go on #scenario:reply' } })).status).toBe(200)
    await expect.poll(async () => taskIn(await stateOf(next.port), 't-login-copy').status).toBe('review')
    expect(sessionIn(await stateOf(next.port), first.sessionId).claudeSessionId).toBe(first.claudeSessionId)
  } finally {
    await stopCurrentHelper(app)
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.02 project and general sessions say C-CHAT-10 after the restart, the task drawer says C-HLP-11, and the next message clears the reason (AC 2b to AC 2e)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    const make = async (owner: object) => {
      const created = await call(app.helperPort, '/api/sessions', { method: 'POST', body: { owner, prompt: 'Work on it #scenario:slow' } })
      expect(created.status, await created.clone().text()).toBe(201)
      return ((await created.json()) as { sessionId: string }).sessionId
    }
    const project = await make({ kind: 'project', projectId: 'p-playground' })
    const general = await make({ kind: 'general' })
    const task = await make({ kind: 'task', taskId: 't-login-copy' })
    await expect.poll(() => [project, general, task].every((id) => sessionIn(savedStore(app), id).state === 'working' && sessionIn(savedStore(app), id).pid !== undefined)).toBe(true)

    process.kill(app.helperPid)
    const next = await newHelper(app, app.helperPid, 10_000)

    const store = await stateOf(next.port)
    for (const id of [project, general, task]) expect(sessionIn(store, id)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-restart' } })
    const origin = `http://127.0.0.1:${next.port}`
    // The app moves its own window to the new helper's origin; a goto before it lands is interrupted by that navigation (BUG-109).
    await app.page.waitForURL((url) => url.port === String(next.port))
    const C_CHAT_10 = 'Stopped because the background helper restarted. Send a message to continue.'
    for (const id of [project, general]) {
      await app.page.goto(`${origin}/sessions/${id}`)
      await expect(app.page.getByRole('log', { name: 'Session messages' }).getByText(C_CHAT_10)).toBeVisible()
    }
    await app.page.goto(`${origin}/projects/p-playground?task=t-login-copy`)
    await expect(app.page.getByRole('dialog').getByText('Stopped because the background helper restarted. Respond to continue.')).toBeVisible()

    // The next message starts a turn and the reason goes (AC 2d).
    expect((await call(next.port, `/api/sessions/${project}/send`, { method: 'POST', body: { text: 'go on #scenario:reply' } })).status).toBe(200)
    await expect.poll(async () => sessionIn(await stateOf(next.port), project).stopped).toBeUndefined()
    await app.page.goto(`${origin}/sessions/${project}`)
    await expect(app.page.getByText('Stopped because the background helper restarted.')).toHaveCount(0)
  } finally {
    await stopCurrentHelper(app)
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.02 an idle session with a recorded pid keeps its status when the helper restarts (AC 2a, negative)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    const created = await call(app.helperPort, '/api/sessions', { method: 'POST', body: { owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Look at the copy #scenario:reply' } })
    const { sessionId } = (await created.json()) as { sessionId: string }
    // Finished its turn, so In review, with the process of the idle session still recorded: all of it saved before the helper dies.
    await expect
      .poll(() => {
        const saved = savedStore(app)
        return sessionIn(saved, sessionId).state === 'idle' && sessionIn(saved, sessionId).pid !== undefined && taskIn(saved, 't-login-copy').status === 'review'
      })
      .toBe(true)

    process.kill(app.helperPid)
    const next = await newHelper(app, app.helperPid, 10_000)

    const store = await stateOf(next.port)
    expect(sessionIn(store, sessionId).state).toBe('idle')
    expect(taskIn(store, 't-login-copy').status).toBe('review')
    expect(taskIn(store, 't-login-copy').session).not.toHaveProperty('stopped')
    expect(taskIn(store, 't-login-copy').history.some((h) => /helper restarted/.test(h.text))).toBe(false)
  } finally {
    await stopCurrentHelper(app)
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})

test('T20.02 crash while closed: the sweep runs at the next start and stops a tree that survived, before Home shows (AC 6)', async () => {
  const first = await launchWithStub()
  let second: Awaited<ReturnType<typeof launchWithStub>> | undefined
  let orphan: ReturnType<typeof spawn> | undefined
  try {
    const session = await startSlowSession(first.app.helperPort, first.childPidFile)
    await first.app.quit()
    process.kill(first.app.helperPid)

    // The helper's own stub died with it (see the top of the file). A tree that survives is made here: a stub started detached,
    // written into the dead helper's store as the process of the working session, as a POSIX helper's `claude` would be.
    const orphanChildFile = path.join(first.spare, 'orphan-child.pid')
    orphan = spawn(process.execPath, [STUB_CLAUDE, 'orphan #scenario:slow', '--session-id', randomUUID()], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...first.app.env, CC_STUB_CHILD_PID_FILE: orphanChildFile } })
    orphan.unref()
    await expect.poll(() => pidIn(orphanChildFile), { message: 'the orphan started its tool process' }).toMatch(/^\d+$/)
    const orphanChild = Number(pidIn(orphanChildFile))
    const saved = savedStore(first.app)
    Object.assign(sessionIn(saved, session.sessionId), { state: 'working', pid: orphan.pid, pidStartedAt: await processStartTime(orphan.pid!) })
    writeFileSync(path.join(first.app.dataDir, 'cc-store.json'), JSON.stringify(saved))
    expect(isAlive(orphan.pid!), 'the orphan outlives the helper').toBe(true)

    second = await launchWithStub({ root: first.app.root, pipe: first.app.pipe })
    // Opening the app started a helper, and its sweep finished before it answered, so the window already shows the result.
    expect(second.app.helperPid).not.toBe(first.app.helperPid)
    expect(isAlive(orphan.pid!), 'the orphan claude is gone').toBe(false)
    expect(isAlive(orphanChild), 'and its tool process').toBe(false)
    expect(readFileSync(path.join(second.app.dataDir, 'logs', 'host.log'), 'utf8')).toContain('sweep: stopped 1 Claude process tree(s) and 1 session(s)')
    const store = await stateOf(second.app.helperPort)
    expect(sessionIn(store, session.sessionId)).toMatchObject({ state: 'stopped' })
    expect(sessionIn(store, session.sessionId).pid).toBeUndefined()
    expect(taskIn(store, 't-login-copy').session).toMatchObject({ stopped: { by: 'helper-restart' } })
    await second.app.page.goto(`http://127.0.0.1:${second.app.helperPort}/projects/p-playground`)
    await expect(second.app.page.getByRole('region', { name: /^Waiting for you/ }).getByText('Stopped because the background helper restarted. Respond to continue.').first()).toBeVisible()
  } finally {
    if (orphan?.pid && isAlive(orphan.pid)) process.kill(orphan.pid)
    if (second) {
      await stopCurrentHelper(second.app)
      await second.app.stop()
      rmSync(second.spare, { recursive: true, force: true })
    }
    await first.app.stop()
    rmSync(first.spare, { recursive: true, force: true })
  }
})

test('T20.02 a helper that dies 4 times in 60 s is not restarted again: the window says it keeps stopping, with the log path (AC 5, negative)', async () => {
  const { app, spare } = await launchWithStub()
  try {
    let pid = app.helperPid
    try {
      for (let restart = 1; restart <= 3; restart++) {
        process.kill(pid)
        pid = (await restarted(app, pid)).pid
      }
    } catch (e) {
      const log = (() => {
        try {
          return readFileSync(path.join(app.dataDir, 'logs', 'host.log'), 'utf8').split(/\r?\n/).slice(-60).join('\n')
        } catch {
          return ''
        }
      })()
      await test.info().attach('host.log (tail)', { body: log, contentType: 'text/plain' })
      throw e
    }
    process.kill(pid)
    await expect(app.page.getByRole('heading', { name: 'The background helper keeps stopping' })).toBeVisible({ timeout: 15_000 })
    await expect(app.page.getByText(`Details are in ${path.join(app.dataDir, 'logs', 'host.log')}.`)).toBeVisible()
    // No fifth helper: the pipe stays empty.
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await expect(hello(app)).rejects.toThrow()
  } finally {
    await app.stop()
    rmSync(spare, { recursive: true, force: true })
  }
})
