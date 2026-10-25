import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { EmptyState } from './EmptyState'

test('T03.05 EmptyState has a heading at level 3 by default, one sentence and a real Button action', async () => {
  const onAction = vi.fn()
  const { container } = render(
    <EmptyState title="No general tasks yet" action="Add task" onAction={onAction}>
      Things that belong to no project.
    </EmptyState>,
  )
  expect(screen.getByRole('heading', { level: 3, name: 'No general tasks yet' })).toBeInTheDocument()
  expect(screen.getByText('Things that belong to no project.')).toHaveClass('cc-empty__text')
  const button = screen.getByRole('button', { name: 'Add task' })
  expect(button).toHaveClass('cc-btn--primary')
  expect(button.querySelector('svg')).not.toBeNull()
  await userEvent.click(button)
  expect(onAction).toHaveBeenCalledTimes(1)
  expect(container.querySelector('.cc-empty__icon')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 EmptyState headingLevel sets the heading and the action can be secondary', () => {
  render(<EmptyState title="No tasks" headingLevel={4} action="Create CLAUDE.md" actionVariant="secondary" actionIcon="pen" />)
  expect(screen.getByRole('heading', { level: 4, name: 'No tasks' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Create CLAUDE.md' })).toHaveClass('cc-btn--secondary')
})

test('T03.05 EmptyState without an action (archived) shows no button (negative)', async () => {
  const { container } = render(<EmptyState title="This folder has no CLAUDE.md yet" icon="book" headingLevel={2} />)
  expect(screen.queryByRole('button')).toBeNull()
  expect(container.querySelector('.cc-empty__text')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 EmptyState compact is marked for a lane', () => {
  const { container } = render(<EmptyState compact title="No tasks in Acme yet" />)
  expect(container.firstElementChild).toHaveClass('cc-empty', 'cc-empty--compact')
})
