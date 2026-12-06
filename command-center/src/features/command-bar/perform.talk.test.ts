import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toastStore } from '../toasts/useToast.ts'
import { perform } from './perform.ts'
import type { Env } from './perform.ts'

const created: unknown[] = []
const sessions: unknown[] = []
let session: { ok: true; sessionId: string; session: object } | { ok: false; error: string }

vi.mock('../../data/commands.ts', () => ({
  send: vi.fn(async (command: unknown) => {
    created.push(command)
    return { kind: 'ok', result: {}, rev: 1 }
  }),
}))
vi.mock('../../data/sessions.ts', () => ({
  createSession: vi.fn(async (body: unknown) => {
    sessions.push(body)
    return session
  }),
}))

const env = (): Env => ({ navigate: vi.fn(), pathname: '/', openTask: vi.fn() })

beforeEach(() => {
  created.length = 0
  sessions.length = 0
  session = { ok: true, sessionId: 's1', session: {} }
  toastStore.reset()
})

describe('command bar: talk about', () => {
  it('T18.02 makes a general task and starts its read-only conversation session with the title as the first message, and says where to open it', async () => {
    const at = env()
    const outcome = await perform({ action: 'talk_about', title: 'Explain hooks' } as never, undefined, at)
    expect(outcome).toEqual({ ok: true })
    expect(created).toEqual([{ type: 'task.create', payload: { id: expect.any(String), title: 'Explain hooks', priority: 'none' } }])
    const id = (created[0] as { payload: { id: string } }).payload.id
    expect(sessions).toEqual([{ owner: { kind: 'task', taskId: id }, prompt: 'Explain hooks' }])
    const toast = toastStore.getState().current!
    expect(toast.text).toBe('Started a conversation about “Explain hooks”')
    toast.action?.run()
    expect(at.openTask).toHaveBeenCalledWith(id, { atConversation: true })
  })

  it('T18.02 a session that could not start leaves the task, says why, and still offers its drawer (negative)', async () => {
    session = { ok: false, error: "Couldn't start Claude: the helper is busy" }
    const at = env()
    const outcome = await perform({ action: 'talk_about', title: 'Explain hooks' } as never, undefined, at)
    expect(outcome).toEqual({ ok: true })
    const toast = toastStore.getState().current!
    expect(toast).toMatchObject({ tone: 'warning', text: "Couldn't start Claude: the helper is busy" })
    expect(toast.action?.label).toBe('Open')
  })
})
