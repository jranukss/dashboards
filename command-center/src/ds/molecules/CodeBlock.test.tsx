import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { afterEach, expect, test, vi } from 'vitest'
import { CodeBlock } from './CodeBlock'

afterEach(() => vi.useRealTimers())

/** userEvent.setup() installs its own clipboard on navigator, so the spy goes on after it. */
function setup(options?: Parameters<typeof userEvent.setup>[0]) {
  const user = userEvent.setup(options)
  const writeText = vi.spyOn(navigator.clipboard, 'writeText')
  return { user, writeText }
}

test('T16.01 the code is a focusable region named with its language', async () => {
  const { container } = render(<CodeBlock language="ts" code="const a = 1" />)
  const region = screen.getByRole('region', { name: 'Code: ts; use arrow keys to scroll' })
  expect(region).toHaveAttribute('tabindex', '0')
  expect(region).toHaveTextContent('const a = 1')
  expect(screen.getByRole('button', { name: 'Copy code' })).toHaveTextContent('Copy')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.01 without a language it shows "text" and the region is named "Code"', () => {
  render(<CodeBlock code="x" />)
  expect(screen.getByText('text')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Code; use arrow keys to scroll' })).toBeInTheDocument()
})

test('T16.01 Copy writes the whole code, announces it, and resets after 2 s', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const { user, writeText } = setup({ advanceTimers: vi.advanceTimersByTime })
  const onCopy = vi.fn()
  render(<CodeBlock language="sh" code={'a\nb'} onCopy={onCopy} />)
  await user.click(screen.getByRole('button', { name: 'Copy code' }))
  expect(writeText).toHaveBeenCalledWith('a\nb')
  expect(onCopy).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('status')).toHaveTextContent('Copied to clipboard')
  expect(screen.getByRole('button', { name: 'Copied' })).toHaveTextContent('Copied')
  await act(async () => {
    vi.advanceTimersByTime(1900)
  })
  expect(screen.getByRole('status')).toHaveTextContent('Copied to clipboard')
  await act(async () => {
    vi.advanceTimersByTime(200)
  })
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument()
})

test('T16.01 a refused clipboard write does not say Copied (negative)', async () => {
  const { user, writeText } = setup()
  writeText.mockRejectedValue(new Error('denied'))
  render(<CodeBlock code="x" />)
  await user.click(screen.getByRole('button', { name: 'Copy code' }))
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})
