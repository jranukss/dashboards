/**
 * The prompt stream of one chat session (architecture §5.1): `query({ prompt })` reads it for as long as the session
 * is open, so a message can be pushed whenever Juan sends one. Same idea as Orca's user-message queue (MIT), written
 * from the SDK's `AsyncIterable<SDKUserMessage>` contract; no code is copied.
 *
 * Messages pushed before the reader asks are kept in order. `end` lets the reader drain them and finish; `fail`
 * makes every reader waiting now, and the next one, throw.
 */
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'

export interface Inbox extends AsyncIterable<SDKUserMessage> {
  /** Queues `message` for the reader; false when the inbox is already ended or failed. */
  push(message: SDKUserMessage): boolean
  /** Ends the stream after the messages already pushed. */
  end(): void
  /** Ends the stream with `error`: every waiting reader, and the next one, rejects with it. */
  fail(error: Error): void
}

export const userMessage = (text: string): SDKUserMessage => ({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null })

interface Waiting {
  resolve: (result: IteratorResult<SDKUserMessage>) => void
  reject: (error: Error) => void
}

export function createInbox(): Inbox {
  const queue: SDKUserMessage[] = []
  const waiting: Waiting[] = []
  let ended = false
  let failure: Error | undefined

  const done = { done: true, value: undefined } as const

  function settleWaiting() {
    for (const w of waiting.splice(0)) {
      if (failure) w.reject(failure)
      else w.resolve(done)
    }
  }

  return {
    push(message) {
      if (ended) return false
      const reader = waiting.shift()
      if (reader) reader.resolve({ done: false, value: message })
      else queue.push(message)
      return true
    },
    end() {
      ended = true
      settleWaiting()
    },
    fail(error) {
      if (failure) return
      failure = error
      ended = true
      queue.length = 0
      settleWaiting()
    },
    [Symbol.asyncIterator]() {
      return {
        next(): Promise<IteratorResult<SDKUserMessage>> {
          const message = queue.shift()
          if (message) return Promise.resolve({ done: false, value: message })
          if (failure) return Promise.reject(failure)
          if (ended) return Promise.resolve(done)
          return new Promise((resolve, reject) => waiting.push({ resolve, reject }))
        },
        return(): Promise<IteratorResult<SDKUserMessage>> {
          ended = true
          settleWaiting()
          return Promise.resolve(done)
        },
      }
    },
  }
}
