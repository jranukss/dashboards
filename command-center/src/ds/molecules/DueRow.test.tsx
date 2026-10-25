import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { DueRow } from './DueRow'

test('T03.05 DueRow is one button named title, project, status, due date and distance; its parts are hidden', async () => {
  const onClick = vi.fn()
  const { container } = render(
    <DueRow day="24" month="Oct · Sat" title="Send the proposal" project={{ name: 'Acme portal', color: 'teal' }} status="progress" relative="in 3 d" fullDate="Sat Oct 24" onClick={onClick} />,
  )
  const row = screen.getByRole('button', { name: 'Send the proposal, Acme portal, In progress, due Sat Oct 24, in 3 d' })
  expect(row).toHaveClass('cc-due', 'cc-focus')
  expect(row.querySelector('.cc-due__date')).toHaveAttribute('aria-hidden', 'true')
  expect(row.querySelector('.cc-due__body')).toHaveAttribute('aria-hidden', 'true')
  expect(row.querySelector('.cc-due__rel')).toHaveAttribute('aria-hidden', 'true')
  await userEvent.click(row)
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 DueRow opens with Enter and Space', async () => {
  const onClick = vi.fn()
  render(<DueRow day="24" month="Oct · Sat" title="Task" status="pending" onClick={onClick} />)
  await userEvent.tab()
  expect(screen.getByRole('button')).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('T03.05 DueRow late is red with an alert icon and the name says late (not colour alone)', async () => {
  const { container } = render(<DueRow day="19" month="Oct · Mon" title="Fix login" project={{ name: 'Acme' }} status="waiting" relative="2 d late" late fullDate="Mon Oct 19" />)
  expect(screen.getByRole('button', { name: 'Fix login, Acme, Waiting for you, due Mon Oct 19, 2 d late' })).toBeInTheDocument()
  const rel = container.querySelector('.cc-due__rel')!
  expect(rel).toHaveClass('cc-due__rel--late')
  expect(rel.querySelector('svg')).not.toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 DueRow late adds the word "late" to the name when the distance does not say it', () => {
  render(<DueRow day="19" month="Oct · Mon" title="Fix login" status="pending" relative="2 days ago" late fullDate="Mon Oct 19" />)
  expect(screen.getByRole('button', { name: 'Fix login, General task, Pending, due Mon Oct 19, 2 days ago, late' })).toBeInTheDocument()
})

test('T03.05 DueRow on time has no alert icon (negative)', () => {
  const { container } = render(<DueRow day="24" month="Oct · Sat" title="T" status="pending" relative="today" fullDate="Sat Oct 24" />)
  expect(container.querySelector('.cc-due__rel svg')).toBeNull()
  expect(container.querySelector('.cc-due__rel')).not.toHaveClass('cc-due__rel--late')
})

test('T03.05 DueRow without a day says "No date" and is a General task when it has no project', async () => {
  const { container } = render(<DueRow title="Tidy downloads" status="pending" />)
  expect(screen.getByRole('button', { name: 'Tidy downloads, General task, Pending, no due date' })).toBeInTheDocument()
  expect(container.querySelector('.cc-due__date')).toHaveClass('cc-due__date--none')
  expect(container.querySelector('.cc-due__date')).toHaveTextContent('No date')
  expect(container.querySelector('.cc-due__rel')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 DueRow label replaces the built name', () => {
  render(<DueRow day="1" month="Nov · Sun" title="T" status="done" label="Custom name" />)
  expect(screen.getByRole('button', { name: 'Custom name' })).toBeInTheDocument()
})

test('T03.05 DueRow keeps a long title whole in the name and cuts it only by CSS', () => {
  const title = 'Write the migration plan for moving every customer account to the new provider'
  render(<DueRow day="30" month="Oct · Fri" title={title} status="progress" fullDate="Fri Oct 30" />)
  const row = screen.getByRole('button')
  expect(row).toHaveAccessibleName(new RegExp(`^${title}`))
  expect(row.querySelector('.cc-due__title')).toHaveTextContent(title)
})
