import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { ChatMessage } from './ChatMessage'

test('T03.06 ChatMessage reads the sender as visible text, then a hidden "said:", then the message', async () => {
  const { container } = render(<ChatMessage from="claude" time="14:02">I fixed the redirect.</ChatMessage>)
  const who = container.querySelector('.cc-msg__who')!
  expect(who).toHaveTextContent('Claude · 14:02 said:')
  expect(who.querySelector('.cc-sr')).toHaveTextContent('said:')
  expect(who.textContent).toMatch(/^Claude · 14:02 said:$/)
  expect(screen.getByText('I fixed the redirect.')).toHaveClass('cc-msg__bubble')
  expect(container.firstElementChild).toHaveClass('cc-msg--claude')
  expect(await axe(container)).toHaveNoViolations()
})

test.each([
  ['you', 'You'],
  ['assistant', 'Assistant'],
  [undefined, 'Assistant'],
  ['claude', 'Claude'],
] as const)('T03.06 ChatMessage from %s is %s', (from, word) => {
  const { container } = render(<ChatMessage from={from}>Hi</ChatMessage>)
  expect(container.querySelector('.cc-msg__who')!.textContent).toBe(`${word} said:`)
})

test('T03.06 ChatMessage final says "Claude\'s final message"', () => {
  const { container } = render(<ChatMessage from="claude" final>Done.</ChatMessage>)
  expect(container.firstElementChild).toHaveClass('cc-msg--final')
  expect(container.querySelector('.cc-msg__who')!.textContent).toBe("Claude's final message said:")
})

test('T03.06 ChatMessage tool step is one line with no sender and no bubble (negative)', () => {
  const { container } = render(<ChatMessage from="tool" time="14:01">Edited calc.py</ChatMessage>)
  expect(container.firstElementChild).toHaveClass('cc-msg--tool')
  expect(container).toHaveTextContent('Edited calc.py')
  expect(container.querySelector('.cc-msg__who')).toBeNull()
  expect(container.querySelector('.cc-msg__bubble')).toBeNull()
  expect(container.querySelector('.cc-msg__time')).toHaveTextContent('14:01')
})

test('T03.06 ChatMessage receipt shows what was filed and an Undo named "Undo: ‹note›"', async () => {
  const onUndo = vi.fn()
  const { container } = render(<ChatMessage from="assistant" filed={{ client: 'Acme', text: 'Ask about the invoice' }} onUndo={onUndo}>Filed.</ChatMessage>)
  expect(container.querySelector('.cc-msg__filed')).toHaveTextContent('Filed under Acme: Ask about the invoice')
  const undo = screen.getByRole('button', { name: 'Undo: Ask about the invoice' })
  expect(undo).toHaveTextContent('Undo')
  await userEvent.click(undo)
  expect(onUndo).toHaveBeenCalledTimes(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.06 ChatMessage undone receipt says "Undone." and has no Undo (negative)', () => {
  const { container } = render(<ChatMessage filed={{ client: 'Acme', text: 'Ask about the invoice' }} undone>Filed.</ChatMessage>)
  expect(container.querySelector('.cc-msg__filed')).toHaveClass('cc-msg__filed--undone')
  expect(container.querySelector('.cc-msg__filed')).toHaveTextContent('Undone.')
  expect(container.querySelector('.cc-msg__filed')).not.toHaveTextContent('Filed under')
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.06 ChatMessage undo={false} hides Undo on a receipt (negative)', () => {
  render(<ChatMessage filed={{ client: 'Acme', text: 'Note' }} undo={false}>Filed.</ChatMessage>)
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.06 ChatMessage not sent shows "Not sent" with Try again only when onRetry is given', async () => {
  const onRetry = vi.fn()
  const { container, rerender } = render(<ChatMessage from="you" failed onRetry={onRetry}>Hello</ChatMessage>)
  expect(container.querySelector('.cc-msg__failed')).toHaveTextContent('Not sent')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledTimes(1)
  expect(await axe(container)).toHaveNoViolations()
  rerender(<ChatMessage from="you" failed>Hello</ChatMessage>)
  expect(screen.queryByRole('button')).toBeNull()
  rerender(<ChatMessage from="you">Hello</ChatMessage>)
  expect(container.querySelector('.cc-msg__failed')).toBeNull()
})

test('T03.14 ChatMessage with a code block is a focusable region named for the sender, and axe is clean', async () => {
  const { container } = render(
    <ChatMessage from="claude" time="14:07">
      Run this:
      <pre><code>npx playwright test --grep @drag --project=chromium --reporter=line --workers=1</code></pre>
    </ChatMessage>,
  )
  const region = screen.getByRole('region', { name: "Claude's message with code; use arrow keys to scroll" })
  expect(region).toHaveClass('cc-msg__bubble')
  expect(region).toHaveAttribute('tabindex', '0')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.14 ChatMessage scrollable forces the region for plain content; a plain message has no tabindex (negative)', () => {
  const { container, rerender } = render(<ChatMessage from="you">Hi</ChatMessage>)
  expect(container.querySelector('.cc-msg__bubble')).not.toHaveAttribute('tabindex')
  expect(screen.queryByRole('region')).toBeNull()
  rerender(<ChatMessage from="you" scrollable>Hi</ChatMessage>)
  expect(screen.getByRole('region', { name: 'Your message with code; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
})

test('T03.16 a You code bubble is named Your message with code', () => {
  render(<ChatMessage from="you"><pre><code>npm run verify</code></pre></ChatMessage>)
  expect(screen.getByRole('region', { name: 'Your message with code; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
  expect(screen.queryByRole('region', { name: /You's/ })).toBeNull()
  expect(screen.getByText('You')).toBeInTheDocument()
})

test("T03.16 Claude and Assistant code bubbles keep the sender's name", () => {
  render(
    <>
      <ChatMessage from="claude"><pre><code>a</code></pre></ChatMessage>
      <ChatMessage from="assistant"><pre><code>b</code></pre></ChatMessage>
    </>,
  )
  expect(screen.getByRole('region', { name: "Claude's message with code; use arrow keys to scroll" })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: "Assistant's message with code; use arrow keys to scroll" })).toBeInTheDocument()
})

test('T10.08 undoDisabled and undoTitle reach the Undo button; without them it renders as before', async () => {
  const onUndo = vi.fn()
  const filed = { client: 'Acme', text: 'Ask about the invoice' }
  const { rerender, container } = render(<ChatMessage filed={filed} onUndo={onUndo} undoDisabled undoTitle="Why not">Filed.</ChatMessage>)
  const undo = screen.getByRole('button', { name: 'Undo: Ask about the invoice' })
  expect(undo).toHaveAttribute('aria-disabled', 'true')
  expect(undo).toHaveAttribute('title', 'Why not')
  expect(undo).toHaveAccessibleDescription('Why not')
  await userEvent.click(undo)
  expect(onUndo).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()

  rerender(<ChatMessage filed={filed} onUndo={onUndo}>Filed.</ChatMessage>)
  const plain = screen.getByRole('button', { name: 'Undo: Ask about the invoice' })
  expect(plain).toBeEnabled()
  expect(plain).not.toHaveAttribute('title')
})
