import { render, screen, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { describe, expect, test } from 'vitest'
import type { ChatItem } from '../../../shared/chat.ts'
import { ChatItems as Items, type ChatItemsProps } from './ChatItems'
import { durationText } from './chatText'

const at = new Date('2026-11-22T14:02:00').getTime()
const ChatItems = (props: Omit<ChatItemsProps, 'now'>) => <Items now={at} {...props} />
const claude = (text: string, extra: Partial<Extract<ChatItem, { kind: 'claude' }>> = {}): ChatItem => ({ kind: 'claude', id: 'c1', at, text, ...extra })
const activity = (id: string, text: string, extra: Partial<Extract<ChatItem, { kind: 'activity' }>> = {}): ChatItem => ({ kind: 'activity', id, at, tool: 'Bash', text, ...extra })
const result = (extra: Partial<Extract<ChatItem, { kind: 'result' }>> = {}): ChatItem => ({ kind: 'result', id: 'r1', at, durationMs: 134_000, costUsd: 0.1, isError: false, ...extra })

describe('T16.02 ChatItems: markdown, code block, raw HTML stays text', () => {
  test('Claude\'s text renders as markdown: headings, lists, bold, inline code and a table', async () => {
    const { container } = render(<ChatItems items={[claude('## Plan\n\n- **one**\n- two with `code`\n\n| a | b |\n| - | - |\n| 1 | 2 |')]} />)
    expect(screen.getByRole('heading', { name: 'Plan' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(container.querySelector('strong')).toHaveTextContent('one')
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /Table/ })).toBeInTheDocument()
    expect(container.querySelector('.cc-msg--plain')).toBeInTheDocument()
    expect((await axe(container)).violations).toEqual([])
  })

  test('Claude headings render one level down, capped at h6, so the page has no second h1 (BUG-098)', () => {
    const { container } = render(<ChatItems items={[claude(['# One', '## Two', '##### Five', '###### Six'].join('\n\n'))]} />)
    expect(container.querySelector('h1')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'One' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Two' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 6, name: 'Five' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 6, name: 'Six' })).toBeInTheDocument()
  })

  test('a fenced block is a CodeBlock with its language and Copy code', () => {
    render(<ChatItems items={[claude('Run:\n\n```bash\nnpm test\n```')]} />)
    expect(screen.getByText('bash')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /Code: bash/ })).toHaveTextContent('npm test')
  })

  test('raw HTML and script stay text, and nothing is injected (negative)', () => {
    const { container } = render(<ChatItems items={[claude('<script>window.hacked = 1</script>\n\n<img src="x" onerror="window.hacked = 2">\n\n<b>bold?</b>')]} />)
    expect(container.querySelector('script, img, b')).toBeNull()
    expect(container).toHaveTextContent('<script>window.hacked = 1</script>')
    expect((window as { hacked?: number }).hacked).toBeUndefined()
  })

  test('links open outside the window; a javascript: link and a markdown image are text (negative)', () => {
    const { container } = render(<ChatItems items={[claude('[docs](https://example.com/a) [bad](javascript:alert(1)) ![pic](https://example.com/p.png) [mail](mailto:a@b.co)')]} />)
    const link = screen.getByRole('link', { name: 'docs' })
    expect(link).toHaveAttribute('href', 'https://example.com/a')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull()
    expect(container).toHaveTextContent('bad')
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('pic')
    expect(screen.getByRole('link', { name: 'mail' })).toHaveAttribute('href', 'mailto:a@b.co')
  })

  test('a very long word wraps inside the message (TR-023) and a streaming message is aria-busy', () => {
    const { container } = render(<ChatItems items={[claude(`x${'y'.repeat(400)}`, { streaming: true })]} />)
    expect(container.querySelector('.cc-msg--plain')).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelector('.cc-prose')).toHaveTextContent('y'.repeat(400))
  })
})

describe('T16.02 ChatItems: the other rows', () => {
  test('Juan\'s message is plain text with its line breaks kept, and markup in it is not interpreted', () => {
    const { container } = render(<ChatItems items={[{ kind: 'you', id: 'y1', at, text: 'one\ntwo <b>x</b>' }]} />)
    expect(container.querySelector('.cc-msg--you')).toHaveTextContent('one two <b>x</b>')
    expect(container.querySelector('b')).toBeNull()
  })

  test('consecutive steps are one ActivityGroup: the running step while it runs, the count when done', () => {
    const { rerender } = render(<ChatItems items={[activity('a1', 'Reading calc.py', { done: true }), activity('a2', 'Running npm test')]} />)
    expect(screen.getAllByRole('button', { name: /Steps/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Running npm test/ })).toBeInTheDocument()
    rerender(<ChatItems items={[activity('a1', 'Reading calc.py', { done: true }), activity('a2', 'Running npm test', { done: true, failed: true })]} />)
    expect(screen.getByRole('button', { name: /2 steps, 1 failed/ })).toBeInTheDocument()
  })

  test('a message between steps splits them into two groups', () => {
    render(<ChatItems items={[activity('a1', 'Reading a', { done: true }), claude('Next'), activity('a2', 'Reading b', { done: true })]} />)
    expect(screen.getAllByRole('button', { name: /Steps/ })).toHaveLength(2)
  })

  test('the result line says how long Claude worked (C-CHAT-3)', () => {
    render(<ChatItems items={[result()]} />)
    expect(screen.getByText('Worked for 2 min 14 s')).toBeInTheDocument()
  })

  test('Stop reads C-CHAT-8, an error reads C-CHAT-6, a usage limit C-CHAT-7', () => {
    const { rerender } = render(<ChatItems items={[result({ interrupted: true })]} />)
    expect(screen.getByText('Stopped by you. Send a message to continue.')).toBeInTheDocument()
    expect(screen.queryByText(/Worked for/)).toBeNull()
    rerender(<ChatItems items={[result({ isError: true, error: 'Out of memory' })]} />)
    expect(screen.getByText('Claude stopped with an error: Out of memory. Send a message to continue.')).toBeInTheDocument()
    rerender(<ChatItems items={[result({ isError: true, error: "You've hit your usage limit. Resets at 5pm" })]} />)
    expect(screen.getByText("Claude stopped: You've hit your usage limit. Resets at 5pm. It doesn't retry on its own.")).toBeInTheDocument()
    rerender(<ChatItems items={[result({ isError: true, error: 'Claude stopped with an error.' })]} />)
    expect(screen.getByText('Claude stopped with an error. Send a message to continue.')).toBeInTheDocument()
  })

  test('an error item outside a turn is an error row', () => {
    render(<ChatItems items={[{ kind: 'error', id: 'e1', at, text: 'Claude stopped unexpectedly.' }]} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Claude stopped with an error: Claude stopped unexpectedly. Send a message to continue.')
  })

  test('queued and paused messages never show in the conversation (negative)', () => {
    render(
      <ChatItems
        items={[
          { kind: 'you', id: 'q', at, text: 'queued one', queued: true },
          { kind: 'you', id: 'p', at, text: 'paused one', paused: true },
          { kind: 'removed', id: 'x', at },
          { kind: 'pauseLifted', id: 'l', at, count: 1, by: 'message' },
        ]}
      />,
    )
    expect(screen.queryByText(/queued one|paused one/)).toBeNull()
  })

  test('history from before this run gets the divider (C-CHAT-4) above its first item', () => {
    render(<ChatItems items={[{ kind: 'you', id: 'h:1', at, text: 'old' }, { kind: 'you', id: 's:1', at, text: 'new' }]} earlierCount={1} />)
    const divider = screen.getByText('Earlier in this conversation')
    expect(divider.compareDocumentPosition(screen.getByText('new')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(document.body).getAllByText(/old|new/)).toHaveLength(2)
  })
})

describe('T16.02 durationText', () => {
  test.each([
    [0, 'under 1 s'],
    [900, 'under 1 s'],
    [1_400, '1 s'],
    [59_400, '59 s'],
    [60_000, '1 min'],
    [134_000, '2 min 14 s'],
    [3_600_000, '1 h'],
    [3_900_000, '1 h 5 min'],
  ])('%d ms is %s', (ms, text) => expect(durationText(ms)).toBe(text))
})
