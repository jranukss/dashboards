import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../shared/commands.ts'
import { COMMAND_TIMEOUT_MS, postCommand } from './api.ts'

const command: Command = { type: 'project.archive', payload: { id: 'p-1' }, expect: { rev: 1 } }

/** A fetch that never answers on its own and rejects the way the browser does when its signal aborts. */
function silentFetch() {
  return vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('postCommand', () => {
  it('T13.08 answers unreachable after COMMAND_TIMEOUT_MS (AC 4)', async () => {
    const controller = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
    vi.stubGlobal('fetch', silentFetch())
    const pending = postCommand(command, 'conn-1', true)
    expect(timeout).toHaveBeenCalledWith(COMMAND_TIMEOUT_MS)
    expect(COMMAND_TIMEOUT_MS).toBe(30_000)
    let settled = false
    void pending.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    controller.abort(new DOMException('The operation timed out.', 'TimeoutError'))
    expect(await pending).toEqual({ kind: 'unreachable' })
  })

  it('T13.08 an answer before the timeout is used, and keepalive is still sent (AC 4 negative)', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ changed: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    expect(await postCommand(command, undefined, true)).toEqual({ kind: 'ok', result: { changed: [] } })
    const init = fetch.mock.calls[0]![1]
    expect(init.keepalive).toBe(true)
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.signal?.aborted).toBe(false)
  })
})
