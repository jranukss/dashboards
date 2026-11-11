import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { ChatPanel, type ChatPanelProps } from './ChatPanel'

/** A controlled panel like a page would build it. */
function Panel(props: Partial<ChatPanelProps> & { onSent?: (text: string) => void }) {
  const [value, setValue] = useState('')
  const { onSent, ...rest } = props
  return (
    <ChatPanel
      messages={[]}
      {...rest}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onSend={() => {
        onSent?.(value)
        setValue('')
      }}
    />
  )
}

test('T03.09 ChatPanel is a section named by its title, the log is role="log" and the composer is labelled "Message" with the hint linked', async () => {
  const { container } = render(<ChatPanel title="Assistant" description="Tell me what happened." messages={[{ from: 'you', time: '14:01', text: 'Hello' }]} value="" />)
  expect(screen.getByRole('region', { name: 'Assistant' })).toBeInTheDocument()
  const log = screen.getByRole('log')
  expect(log).toHaveAttribute('aria-live', 'polite')
  expect(within(log).getByText('Hello')).toBeInTheDocument()
  const input = screen.getByRole('textbox', { name: 'Message' })
  expect(input).toHaveAccessibleDescription('Enter sends · Shift+Enter for a new line')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ChatPanel Enter sends and Shift+Enter adds a line (Q-029)', async () => {
  const onSent = vi.fn()
  render(<Panel onSent={onSent} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.type(input, 'a{Shift>}{Enter}{/Shift}b')
  expect(onSent).not.toHaveBeenCalled()
  expect(input).toHaveValue('a\nb')
  await userEvent.keyboard('{Enter}')
  expect(onSent).toHaveBeenCalledExactlyOnceWith('a\nb')
  expect(input).toHaveValue('')
  expect(input).toHaveFocus()
})

test('T03.09 ChatPanel Enter on an empty composer sends nothing and adds no line (negative)', async () => {
  const onSent = vi.fn()
  render(<Panel onSent={onSent} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.click(input)
  await userEvent.keyboard('{Enter}')
  expect(onSent).not.toHaveBeenCalled()
  expect(input).toHaveValue('')
})

test('T03.09 ChatPanel the Send button is disabled while empty and sends when clicked, keeping focus in the composer', async () => {
  const onSent = vi.fn()
  render(<Panel onSent={onSent} sendLabel="Send" />)
  const send = screen.getByRole('button', { name: 'Send' })
  expect(send).toBeDisabled()
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.type(input, 'hi')
  await userEvent.click(send)
  expect(onSent).toHaveBeenCalledExactlyOnceWith('hi')
  expect(input).toHaveFocus()
})

test('T03.09 ChatPanel Enter during IME composition does not send (negative)', () => {
  const onSend = vi.fn()
  render(<ChatPanel messages={[]} value="こん" onChange={() => {}} onSend={onSend} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }))
  expect(onSend).not.toHaveBeenCalled()
})

test.each([true, false])('T03.15 ChatPanel Enter with keyCode 229 does not send (isComposing %s) (negative)', (isComposing) => {
  const onSend = vi.fn()
  render(<ChatPanel messages={[]} value="こん" onChange={() => {}} onSend={onSend} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, isComposing }))
  expect(onSend).not.toHaveBeenCalled()
  expect(input).toHaveValue('こん')
})

test('T03.15 ChatPanel plain Enter (keyCode 13) sends; Shift+Enter does not', () => {
  const onSend = vi.fn()
  render(<ChatPanel messages={[]} value="hi" onChange={() => {}} onSend={onSend} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, shiftKey: true, bubbles: true }))
  expect(onSend).not.toHaveBeenCalled()
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }))
  expect(onSend).toHaveBeenCalledOnce()
})

test('T03.09 ChatPanel replying disables the composer, shows the line, and focus returns when the reply ends', async () => {
  const { rerender } = render(<ChatPanel title="Claude" messages={[]} value="hi" onChange={() => {}} onSend={() => {}} />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  rerender(<ChatPanel title="Claude" messages={[]} value="" onChange={() => {}} onSend={() => {}} busy />)
  expect(input).toBeDisabled()
  expect(screen.getByText('Claude is replying…')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  rerender(<ChatPanel title="Claude" messages={[]} value="" onChange={() => {}} onSend={() => {}} />)
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus()
})

test('T03.09 ChatPanel the Assistant says "Assistant is writing…" and busyText overrides it', () => {
  const { rerender } = render(<ChatPanel messages={[]} value="" busy />)
  expect(screen.getByText('Assistant is writing…')).toBeInTheDocument()
  rerender(<ChatPanel messages={[]} value="" busy busyText="Filing the note…" />)
  expect(screen.getByText('Filing the note…')).toBeInTheDocument()
})

test('T03.09 ChatPanel does not take focus on its own after a busy period it did not start (negative)', () => {
  const { rerender } = render(<ChatPanel messages={[]} value="" busy />)
  rerender(<ChatPanel messages={[]} value="" />)
  expect(screen.getByRole('textbox', { name: 'Message' })).not.toHaveFocus()
})

test('T03.09 ChatPanel after an instant reply (busy never set), typing then a later busy period does not pull focus (negative)', async () => {
  const props = { messages: [], onChange: () => {}, onSend: () => {} }
  const { rerender } = render(<ChatPanel {...props} value="hi" />)
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.type(input, 'x')
  input.blur()
  rerender(<ChatPanel {...props} value="" busy />)
  rerender(<ChatPanel {...props} value="" />)
  expect(input).not.toHaveFocus()
})

test('T03.09 ChatPanel a whitespace-only message cannot be sent by Enter or the button (negative)', async () => {
  const onSend = vi.fn()
  render(<ChatPanel messages={[]} value="   " onChange={() => {}} onSend={onSend} />)
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.click(input)
  await userEvent.keyboard('{Enter}')
  expect(onSend).not.toHaveBeenCalled()
})

test('T03.09 ChatPanel empty log shows emptyText; not sent shows Try again; the failed text is kept', async () => {
  const onRetry = vi.fn()
  const { rerender } = render(<ChatPanel messages={[]} emptyText="Tell me what happened this week." value="" />)
  expect(screen.getByText('Tell me what happened this week.')).toBeInTheDocument()
  rerender(<ChatPanel messages={[{ from: 'you', text: 'Add a note', failed: true, onRetry }]} emptyText="Tell me what happened this week." value="Add a note" />)
  expect(screen.queryByText('Tell me what happened this week.')).toBeNull()
  expect(screen.getByText(/Not sent/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledOnce()
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Add a note')
})

test('T03.09 ChatPanel read-only has the log and no composer (negative)', async () => {
  const { container } = render(<ChatPanel title="Claude" messages={[{ from: 'claude', text: 'Done.' }]} readOnly />)
  expect(screen.getByRole('log')).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.09 ChatPanel messages carry a receipt with Undo and the final message marker', async () => {
  const onUndo = vi.fn()
  render(<ChatPanel messages={[{ from: 'assistant', text: 'Filed.', filed: { client: 'Acme', text: 'Ask about the invoice' }, onUndo }, { from: 'claude', text: 'All done.', final: true }]} value="" />)
  await userEvent.click(screen.getByRole('button', { name: 'Undo: Ask about the invoice' }))
  expect(onUndo).toHaveBeenCalledOnce()
  expect(screen.getByText(/Claude's final message/)).toBeInTheDocument()
})

test('T03.09 two ChatPanels keep their own ids (negative)', () => {
  render(
    <>
      <ChatPanel title="One" messages={[]} value="" />
      <ChatPanel title="Two" messages={[]} value="" />
    </>,
  )
  expect(screen.getByRole('region', { name: 'One' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Two' })).toBeInTheDocument()
  expect(screen.getAllByRole('textbox', { name: 'Message' })).toHaveLength(2)
})

/** jsdom has no layout: give the log a size and a scroll position. */
function sizeLog(log: HTMLElement, scrollTop: number) {
  Object.defineProperty(log, 'scrollHeight', { value: 1000, configurable: true })
  Object.defineProperty(log, 'clientHeight', { value: 200, configurable: true })
  log.scrollTop = scrollTop
}

test('T10.03 ChatPanel scrolled up: a new reply does not move the log and a "New message" pill jumps down (AC 4)', async () => {
  const messages = [{ from: 'you' as const, text: 'One' }, { from: 'assistant' as const, text: 'Two' }]
  const { rerender } = render(<ChatPanel messages={messages} value="" />)
  const log = screen.getByRole('log')
  sizeLog(log, 800)
  fireEvent.scroll(log)
  rerender(<ChatPanel messages={[...messages, { from: 'assistant', text: 'Three' }]} value="" />)
  expect(log.scrollTop).toBe(1000)
  expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()

  log.scrollTop = 100
  fireEvent.scroll(log)
  rerender(<ChatPanel messages={[...messages, { from: 'assistant', text: 'Three' }, { from: 'assistant', text: 'Four' }]} value="" />)
  expect(log.scrollTop).toBe(100)
  await userEvent.click(screen.getByRole('button', { name: 'New message' }))
  expect(log.scrollTop).toBe(1000)
  expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()
  expect(log).toHaveFocus()
})

test("T10.03 ChatPanel scrolled up: Juan's own new message still scrolls to the end, and scrolling back down clears the pill", () => {
  const messages = [{ from: 'assistant' as const, text: 'One' }]
  const { rerender } = render(<ChatPanel messages={messages} value="" />)
  const log = screen.getByRole('log')
  sizeLog(log, 100)
  fireEvent.scroll(log)
  rerender(<ChatPanel messages={[...messages, { from: 'assistant', text: 'Two' }]} value="" />)
  expect(screen.getByRole('button', { name: 'New message' })).toBeInTheDocument()
  log.scrollTop = 800
  fireEvent.scroll(log)
  expect(screen.queryByRole('button', { name: 'New message' })).toBeNull()

  log.scrollTop = 100
  fireEvent.scroll(log)
  rerender(<ChatPanel messages={[...messages, { from: 'assistant', text: 'Two' }, { from: 'you', text: 'Mine' }]} value="" />)
  expect(log.scrollTop).toBe(1000)
})

test('T10.03 ChatPanel sendDisabled disables Send and Enter, with the title (negative: nothing is sent)', async () => {
  const onSent = vi.fn()
  render(<Panel onSent={onSent} sendDisabled sendTitle="No can do" />)
  const input = screen.getByRole('textbox', { name: 'Message' })
  await userEvent.type(input, 'hello{Enter}')
  expect(onSent).not.toHaveBeenCalled()
  expect(input).toHaveValue('hello')
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('title', 'No can do')
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAccessibleDescription('No can do')
})

test('T08.02 ChatPanel with typeWhileBusy shows the busy line, keeps the text editable, and neither Enter nor Send sends', async () => {
  const onSent = vi.fn()
  render(<Panel busy typeWhileBusy title="Claude" onSent={onSent} />)
  expect(screen.getByText('Claude is replying…')).toBeInTheDocument()
  const input = screen.getByRole('textbox', { name: 'Message' })
  expect(input).toBeEnabled()
  await userEvent.type(input, 'next{Enter}')
  expect(onSent).not.toHaveBeenCalled()
  expect(input).toHaveValue('next')
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
})
