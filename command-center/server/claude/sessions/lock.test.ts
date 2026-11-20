import { describe, expect, it } from 'vitest'
import { createSessionLock } from './lock.ts'

describe('session lock', () => {
  it('T15.04 second owner refused with the view in the reason', () => {
    const lock = createSessionLock()
    expect(lock.acquire('s1', 'chat')).toEqual({ ok: true })
    expect(lock.acquire('s1', 'terminal')).toEqual({ ok: false, owner: 'chat', reason: 'This session is already open in the chat' })
    expect(lock.acquire('s1', 'run')).toMatchObject({ ok: false, reason: 'This session is already open in the chat' })
    expect(lock.holder('s1')).toBe('chat')
  })

  it('names the terminal and the background run too', () => {
    const lock = createSessionLock()
    lock.acquire('s1', 'terminal')
    expect(lock.acquire('s1', 'chat')).toMatchObject({ ok: false, reason: 'This session is already open in the terminal' })
    lock.acquire('s2', 'run')
    expect(lock.acquire('s2', 'chat')).toMatchObject({ ok: false, reason: 'This session is already open in the background run' })
  })

  it('the holder may take it again; only the holder can release it; another session is independent', () => {
    const lock = createSessionLock()
    lock.acquire('s1', 'chat')
    expect(lock.acquire('s1', 'chat')).toEqual({ ok: true })
    lock.release('s1', 'terminal')
    expect(lock.holder('s1')).toBe('chat')
    expect(lock.acquire('s2', 'terminal')).toEqual({ ok: true })
    lock.release('s1', 'chat')
    expect(lock.holder('s1')).toBeUndefined()
    expect(lock.acquire('s1', 'terminal')).toEqual({ ok: true })
  })
})
