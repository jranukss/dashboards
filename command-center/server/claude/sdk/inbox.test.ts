import { describe, expect, it } from 'vitest'
import { createInbox, userMessage } from './inbox.ts'

const text = (m: { message: { content: unknown } }) => m.message.content

describe('inbox', () => {
  it('T15.04 push, fail and end settle every waiting message', async () => {
    const ended = createInbox()
    const a = ended[Symbol.asyncIterator]()
    const waitingEnd = [a.next(), a.next(), a.next()]
    ended.push(userMessage('one'))
    ended.end()
    const results = await Promise.all(waitingEnd)
    expect(results.map((r) => r.done)).toEqual([false, true, true])
    expect(results[0]!.value && text(results[0]!.value)).toBe('one')

    const failed = createInbox()
    const b = failed[Symbol.asyncIterator]()
    const waitingFail = [b.next(), b.next()]
    failed.fail(new Error('process died'))
    for (const w of waitingFail) await expect(w).rejects.toThrow('process died')
    await expect(b.next()).rejects.toThrow('process died')
  })

  it('keeps messages pushed before the reader asks, in order, and drains them after end', async () => {
    const inbox = createInbox()
    expect(inbox.push(userMessage('one'))).toBe(true)
    inbox.push(userMessage('two'))
    inbox.end()
    const seen: unknown[] = []
    for await (const m of inbox) seen.push(text(m))
    expect(seen).toEqual(['one', 'two'])
  })

  it('refuses a push after end or fail (negative)', async () => {
    const ended = createInbox()
    ended.end()
    expect(ended.push(userMessage('late'))).toBe(false)
    const failed = createInbox()
    failed.push(userMessage('dropped'))
    failed.fail(new Error('x'))
    expect(failed.push(userMessage('late'))).toBe(false)
    await expect(failed[Symbol.asyncIterator]().next()).rejects.toThrow('x')
  })

  it('a reader that stops early ends the stream', async () => {
    const inbox = createInbox()
    const it = inbox[Symbol.asyncIterator]()
    const pending = it.next()
    await it.return?.()
    expect((await pending).done).toBe(true)
    expect(inbox.push(userMessage('late'))).toBe(false)
  })
})
