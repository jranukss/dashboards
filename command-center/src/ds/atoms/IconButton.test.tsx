import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { IconButton } from './IconButton'

test('T03.02 IconButton is named and titled by its label, with a hidden icon', async () => {
  const { container } = render(<IconButton icon="close" label="Close" />)
  const button = screen.getByRole('button', { name: 'Close' })
  expect(button).toHaveAttribute('title', 'Close')
  expect(button).toHaveAttribute('type', 'button')
  expect(button).toHaveClass('cc-btn', 'cc-focus', 'cc-btn--icon', 'cc-btn--secondary')
  expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 IconButton runs on click, Enter and Space', async () => {
  const onClick = vi.fn()
  render(<IconButton icon="refresh" label="Refresh calendar" variant="ghost" size="sm" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Refresh calendar' })
  expect(button).toHaveClass('cc-btn--ghost', 'cc-btn--sm')
  await userEvent.click(button)
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(3)
})

test('T03.02 a loading IconButton spins, has aria-busy and is not clickable (negative)', async () => {
  const onClick = vi.fn()
  const { container } = render(<IconButton icon="refresh" label="Refresh calendar" loading onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Refresh calendar' })
  expect(button).toHaveAttribute('aria-busy', 'true')
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).toHaveClass('cc-btn--spinning')
  await userEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.02 a disabled IconButton does not run', async () => {
  const onClick = vi.fn()
  render(<IconButton icon="trash" label="Delete" disabled onClick={onClick} />)
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(onClick).not.toHaveBeenCalled()
})

test('T13.06 disabledReason keeps the IconButton focusable and describes the reason', async () => {
  render(<IconButton icon="close" label="Close" disabledReason="Not now." />)
  const button = screen.getByRole('button', { name: 'Close' })
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).not.toHaveAttribute('disabled')
  expect(button).toHaveAttribute('title', 'Not now.')
  expect(button).toHaveAccessibleDescription('Not now.')
  await userEvent.tab()
  expect(button).toHaveFocus()
})

test('T13.06 disabledReason ignores click, Enter, Space and form submit on IconButton (negative)', async () => {
  const onClick = vi.fn()
  const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
  render(
    <form onSubmit={onSubmit}>
      <IconButton icon="close" label="Close" disabledReason="Not now." onClick={onClick} />
    </form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  screen.getByRole('button', { name: 'Close' }).focus()
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard(' ')
  expect(onClick).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
})
