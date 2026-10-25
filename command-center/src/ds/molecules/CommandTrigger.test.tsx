import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { CommandTrigger } from './CommandTrigger'

test('T03.05 CommandTrigger is a button named from the placeholder then the key (no aria-label), with aria-keyshortcuts', async () => {
  const onClick = vi.fn()
  const { container } = render(<CommandTrigger placeholder="Tell Claude what to do: add a task" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Tell Claude what to do: add a task Ctrl K' })
  expect(button).not.toHaveAttribute('aria-label')
  expect(button).toHaveAttribute('aria-keyshortcuts', 'Control+K')
  expect(button).toHaveClass('cc-cmd', 'cc-focus')
  expect(container.querySelector('kbd')).toHaveTextContent('Ctrl K')
  await userEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 CommandTrigger opens with Enter and Space', async () => {
  const onClick = vi.fn()
  render(<CommandTrigger onClick={onClick} />)
  await userEvent.tab()
  expect(screen.getByRole('button')).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('T03.05 CommandTrigger disabled shows its reason, linked with aria-describedby, and does not click', async () => {
  const onClick = vi.fn()
  const { container } = render(<CommandTrigger disabled disabledReason="Claude CLI not found" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Tell Claude what to do Ctrl K' })
  expect(button).toBeDisabled()
  expect(button).toHaveAccessibleDescription('Claude CLI not found')
  await userEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 CommandTrigger shows no reason unless it is disabled (negative), and two reasons have different ids', () => {
  const { container } = render(
    <>
      <CommandTrigger disabledReason="Claude CLI not found" />
      <CommandTrigger disabled disabledReason="A" />
      <CommandTrigger disabled disabledReason="B" />
    </>,
  )
  expect(screen.queryByText('Claude CLI not found')).toBeNull()
  const ids = Array.from(container.querySelectorAll('.cc-cmd__why')).map((e) => e.id)
  expect(new Set(ids).size).toBe(2)
})

test('T03.05 CommandTrigger keeps aria-keyshortcuts at Control+K and names the key it shows', () => {
  render(<CommandTrigger shortcut="Ctrl J" />)
  expect(screen.getByRole('button', { name: 'Tell Claude what to do Ctrl J' })).toHaveAttribute('aria-keyshortcuts', 'Control+K')
})
