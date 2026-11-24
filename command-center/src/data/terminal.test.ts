import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connectTerminal } from './terminal.ts'

/** Records what the client does to its socket; the test plays the server. */
class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static all: FakeSocket[] = []
  readyState = FakeSocket.CONNECTING
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  closed = false
  url: string
  second: unknown
  constructor(url: string, second?: unknown) {
    this.url = url
    this.second = second
    FakeSocket.all.push(this)
  }
  send(text: string) {
    this.sent.push(text)
  }
  close() {
    this.closed = true
  }
  open() {
    this.readyState = FakeSocket.OPEN
    this.onopen?.()
  }
  say(data: unknown) {
    this.onmessage?.({ data })
  }
  end(code: number, reason = '') {
    this.onclose?.({ code, reason })
  }
}

beforeEach(() => {
  FakeSocket.all = []
  vi.stubGlobal('WebSocket', FakeSocket)
})
afterEach(() => vi.unstubAllGlobals())

describe('terminal client', () => {
  it('T17.01 connects to the page’s own origin with no headers', () => {
    connectTerminal('s 1')
    const [socket] = FakeSocket.all
    expect(socket!.url).toBe(`ws://${location.host}/api/terminal/s%201`)
    expect(socket!.second).toBeUndefined()
  })

  it('T17.01 a Node client gives a base URL and the token goes in a header, never in the URL', () => {
    connectTerminal('s1', { baseUrl: 'ws://127.0.0.1:5555', token: 'secret' })
    const [socket] = FakeSocket.all
    expect(socket!.url).toBe('ws://127.0.0.1:5555/api/terminal/s1')
    expect(socket!.second).toEqual({ headers: { 'x-cc-host-token': 'secret' } })
  })

  it('T17.01 frames sent before the socket opens wait for it, in order', () => {
    const terminal = connectTerminal('s1', { baseUrl: 'ws://x' })
    const [socket] = FakeSocket.all
    terminal.open(100, 30)
    terminal.send('hello\r')
    terminal.resize(90, 20)
    expect(socket!.sent).toEqual([])
    socket!.open()
    expect(socket!.sent.map((text) => JSON.parse(text))).toEqual([{ t: 'open', cols: 100, rows: 30 }, { t: 'in', d: 'hello\r' }, { t: 'resize', cols: 90, rows: 20 }])
    terminal.send('more')
    expect(JSON.parse(socket!.sent.at(-1)!)).toEqual({ t: 'in', d: 'more' })
  })

  it('T17.01 open without a size sends no size', () => {
    const terminal = connectTerminal('s1', { baseUrl: 'ws://x' })
    const [socket] = FakeSocket.all
    socket!.open()
    terminal.open()
    expect(JSON.parse(socket!.sent[0]!)).toEqual({ t: 'open' })
  })

  it('T17.01 output goes to every listener until it is removed; binary data is ignored', () => {
    const terminal = connectTerminal('s1', { baseUrl: 'ws://x' })
    const [socket] = FakeSocket.all
    const a: string[] = []
    const b: string[] = []
    const stopA = terminal.onData((text) => a.push(text))
    terminal.onData((text) => b.push(text))
    socket!.say('one')
    stopA()
    socket!.say('two')
    socket!.say(new ArrayBuffer(2))
    expect([a, b]).toEqual([['one'], ['one', 'two']])
  })

  it('T17.01 the close codes say why it ended: exit code, refusal reason, anything else', () => {
    const ends: unknown[] = []
    const exit = connectTerminal('s1', { baseUrl: 'ws://x' })
    exit.onExit((end) => ends.push(end))
    FakeSocket.all[0]!.end(4000, 'exit:3')
    const refused = connectTerminal('s1', { baseUrl: 'ws://x' })
    refused.onExit((end) => ends.push(end))
    FakeSocket.all[1]!.end(4001, 'This session is already open in the chat')
    const dropped = connectTerminal('s1', { baseUrl: 'ws://x' })
    dropped.onExit((end) => ends.push(end))
    FakeSocket.all[2]!.end(1006)
    expect(ends).toEqual([{ kind: 'exit', code: 3 }, { kind: 'refused', reason: 'This session is already open in the chat' }, { kind: 'closed', reason: '' }])
  })

  it('T17.01 onExit after the end is told at once; close closes the socket', () => {
    const terminal = connectTerminal('s1', { baseUrl: 'ws://x' })
    FakeSocket.all[0]!.end(4000, 'exit:0')
    const heard = vi.fn()
    terminal.onExit(heard)
    expect(heard).toHaveBeenCalledWith({ kind: 'exit', code: 0 })
    terminal.close()
    expect(FakeSocket.all[0]!.closed).toBe(true)
  })
})
