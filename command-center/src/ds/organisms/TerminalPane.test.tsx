import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { TerminalPane, type TerminalPaneProps } from './TerminalPane'

const states: Array<TerminalPaneProps['state']> = ['connecting', 'live', 'exited', 'reconnecting', 'failed']

test('T16.11 the frame is a section "Claude terminal" with the bar text from the default keys', () => {
  render(<TerminalPane>host</TerminalPane>)
  const frame = screen.getByRole('region', { name: 'Claude terminal' })
  expect(frame.tagName).toBe('SECTION')
  expect(frame.querySelector('.cc-term__leave')).toHaveTextContent('Ctrl+] or Ctrl+[ moves focus out of the terminal')
  expect([...frame.querySelectorAll('.cc-term__leave kbd')].map((k) => k.textContent)).toEqual(['Ctrl+]', 'Ctrl+['])
})

test('T16.11 the screen group is named C-TERM-4 and described by C-TERM-5, and the name has no key text (negative)', () => {
  render(<TerminalPane>host</TerminalPane>)
  const screenGroup = screen.getByRole('group', { name: 'Terminal input and output' })
  expect(screenGroup).toHaveAccessibleDescription('Press Control plus right bracket or Control plus left bracket to leave.')
  expect(screenGroup).toHaveTextContent('host')
  expect(screenGroup.getAttribute('aria-label')).not.toMatch(/Control|Command|Ctrl|Cmd|bracket|\]|\[/)
})

test('T16.11 Mac props change the bar and the description', () => {
  render(<TerminalPane leaveKey="Cmd+] or Cmd+[" keysDescription="Press Command plus right bracket or Command plus left bracket to leave." />)
  expect(screen.getByRole('region', { name: 'Claude terminal' }).querySelector('.cc-term__leave')).toHaveTextContent('Cmd+] or Cmd+[ moves focus out of the terminal')
  const screenGroup = screen.getByRole('group', { name: 'Terminal input and output' })
  expect(screenGroup).toHaveAccessibleDescription('Press Command plus right bracket or Command plus left bracket to leave.')
  expect(screen.queryByText(/Control plus/)).toBeNull()
})

test('T16.11 a custom label names the frame and the description ids follow the id prop', () => {
  render(<TerminalPane label="Terminal of Fix login" id="t1" />)
  expect(screen.getByRole('region', { name: 'Terminal of Fix login' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Terminal input and output' })).toHaveAttribute('aria-describedby', 't1-keys')
})

test('T16.11 connecting and reconnecting are status lines; exited is a status with Start again; failed is the only alert', () => {
  const { rerender } = render(<TerminalPane state="connecting" />)
  expect(screen.getByRole('status')).toHaveTextContent('Starting Claude…')
  expect(screen.queryByRole('alert')).toBeNull()

  rerender(<TerminalPane state="reconnecting" />)
  expect(screen.getByRole('status')).toHaveTextContent('Reconnecting to Claude…')

  rerender(<TerminalPane state="exited" exitCode={1} />)
  expect(screen.getByRole('status')).toHaveTextContent('Claude Code exited (code 1). Start again continues this conversation.')
  expect(screen.queryByRole('alert')).toBeNull()

  rerender(<TerminalPane state="failed" reason="The terminal closed." />)
  expect(screen.getByRole('alert')).toHaveTextContent('The terminal closed.')
  expect(screen.queryByRole('status')).toBeNull()

  rerender(<TerminalPane state="live" />)
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('T16.11 Copy selection says why it is unavailable and is enabled with copyDisabled=false', async () => {
  const user = userEvent.setup()
  const onCopy = vi.fn()
  const { rerender } = render(<TerminalPane copyDisabled onCopy={onCopy} />)
  const copy = screen.getByRole('button', { name: 'Copy selection' })
  expect(copy).toHaveAttribute('aria-disabled', 'true')
  expect(copy).toHaveAccessibleDescription('Select text in the terminal first')
  expect(copy).toHaveAccessibleName('Copy selection')
  await user.click(copy)
  expect(onCopy).not.toHaveBeenCalled()

  rerender(<TerminalPane copyDisabled={false} onCopy={onCopy} />)
  const enabled = screen.getByRole('button', { name: 'Copy selection' })
  expect(enabled).not.toHaveAttribute('aria-disabled', 'true')
  expect(enabled).not.toHaveAccessibleDescription()
  await user.click(enabled)
  expect(onCopy).toHaveBeenCalledOnce()
})

test('T16.11 Start again and Try again call their handlers', async () => {
  const user = userEvent.setup()
  const onRestart = vi.fn()
  const onRetry = vi.fn()
  const { rerender } = render(<TerminalPane state="exited" onRestart={onRestart} onRetry={onRetry} />)
  await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Start again' }))
  expect(onRestart).toHaveBeenCalledOnce()
  expect(onRetry).not.toHaveBeenCalled()
  rerender(<TerminalPane state="failed" onRestart={onRestart} onRetry={onRetry} />)
  await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledOnce()
  expect(screen.getByText("Couldn't connect to the terminal.")).toBeInTheDocument()
})

test('T16.11 the hint line is the default or the pasteHint', () => {
  const { rerender } = render(<TerminalPane />)
  expect(screen.getByText('Copy: select text, then Ctrl Shift C · Paste: Ctrl Shift V')).toBeInTheDocument()
  rerender(<TerminalPane pasteHint="Copy: Cmd C · Paste: Cmd V" />)
  expect(screen.getByText('Copy: Cmd C · Paste: Cmd V')).toBeInTheDocument()
})

for (const state of states) {
  test(`T16.11 the ${state} state has no axe violations`, async () => {
    const { container } = render(<TerminalPane state={state} copyDisabled={state !== 'live'}><pre>$ claude</pre></TerminalPane>)
    expect(await axe(container)).toHaveNoViolations()
  })
}
