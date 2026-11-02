import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { TaskCard } from './TaskCard'

const moveMenu = [
  { heading: 'Move' },
  { label: 'Move to top' },
  { label: 'Move up' },
  { label: 'Move down' },
  { label: 'Move to bottom' },
  { label: 'Move to In review' },
]

test('T03.06 TaskCard is an article; the title button is named "‹title›, ‹status›, due ‹date›, ‹priority›" and starts with the visible title', async () => {
  const onOpen = vi.fn()
  const { container } = render(
    <TaskCard title="Send the proposal" status="progress" due="Oct 24" priority="high" action="open" onOpen={onOpen} />,
  )
  expect(screen.getByRole('article')).toBeInTheDocument()
  const open = screen.getByRole('button', { name: 'Send the proposal, In progress, due Oct 24, High priority' })
  expect(open).toHaveTextContent('Send the proposal')
  expect(open.closest('h3')).not.toBeNull()
  await userEvent.click(open)
  expect(onOpen).toHaveBeenCalledTimes(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.06 TaskCard late adds ", late" after the date; no date and no priority leave their parts out (negative)', () => {
  const { rerender } = render(<TaskCard title="Fix login" status="waiting" due="Oct 19" dueState="late" dueLate="2 d late" priority="medium" />)
  expect(screen.getByRole('button', { name: 'Fix login, Waiting for you, due Oct 19, late, Medium priority' })).toBeInTheDocument()
  expect(screen.getByText('Oct 19 · 2 d late')).toHaveClass('cc-task__due--late')
  rerender(<TaskCard title="Tidy" status="pending" priority="none" />)
  expect(screen.getByRole('button', { name: 'Tidy, Pending' })).toBeInTheDocument()
  expect(screen.queryByRole('img')).toBeNull()
})

test('T03.06 TaskCard on time shows a clock and the late word is not in the name (negative)', () => {
  const { container } = render(<TaskCard title="Task" due="Oct 24" dueState="today" />)
  expect(screen.getByRole('button', { name: 'Task, Pending, due Oct 24' })).toBeInTheDocument()
  expect(container.querySelector('.cc-task__due')).not.toHaveClass('cc-task__due--late')
})

test('T03.06 TaskCard priority is a named image with three bars', () => {
  const { container } = render(<TaskCard title="Task" priority="low" />)
  expect(screen.getByRole('img', { name: 'Low priority' })).toBeInTheDocument()
  expect(container.querySelectorAll('.cc-prio i.on')).toHaveLength(1)
})

test('T03.06 TaskCard Tab goes title, grip, action; the action is named "‹label›: ‹title›"', async () => {
  render(<TaskCard title="Write the plan" status="pending" action="start" onAction={() => {}} onGripKeyDown={() => {}} />)
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'Write the plan, Pending' })).toHaveFocus()
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'Move Write the plan' })).toHaveFocus()
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'Start in Claude: Write the plan' })).toHaveFocus()
})

test.each([
  ['start', 'Start in Claude', 'secondary'],
  ['open', 'Open conversation', 'secondary'],
  ['respond', 'Respond', 'primary'],
  ['retry', 'Try again', 'secondary'],
] as const)('T03.06 TaskCard action %s is a "%s" button that calls onAction (%s)', async (action, label, variant) => {
  const onAction = vi.fn()
  render(<TaskCard title="Task" action={action} onAction={onAction} />)
  const b = screen.getByRole('button', { name: `${label}: Task` })
  expect(b).toHaveClass(`cc-btn--${variant}`)
  await userEvent.click(b)
  expect(onAction).toHaveBeenCalledTimes(1)
})

test('T03.06 TaskCard with no action has one button fewer, and a loading action ignores clicks', async () => {
  const onAction = vi.fn()
  const { rerender } = render(<TaskCard title="Task" />)
  expect(screen.getAllByRole('button')).toHaveLength(2)
  rerender(<TaskCard title="Task" action="start" actionLoading onAction={onAction} />)
  const b = screen.getByRole('button', { name: 'Start in Claude: Task' })
  expect(b).toHaveAttribute('aria-busy', 'true')
  await userEvent.click(b)
  expect(onAction).not.toHaveBeenCalled()
})

test('T03.06 TaskCard grip with a Move menu: click and Enter open it, Space calls onGripKeyDown and does not (Q-049)', async () => {
  const onGripKeyDown = vi.fn()
  render(<TaskCard title="Write the plan" moveMenu={moveMenu} onGripKeyDown={onGripKeyDown} />)
  const grip = screen.getByRole('button', { name: 'Move Write the plan' })
  expect(grip).toHaveAttribute('aria-haspopup', 'menu')
  expect(grip).toHaveAttribute('aria-roledescription', 'draggable')

  await userEvent.click(grip)
  expect(screen.getByRole('menu')).toBeInTheDocument()
  expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'Move to In review'])
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(grip).toHaveFocus()

  await userEvent.keyboard('{Enter}')
  expect(screen.getByRole('menu')).toBeInTheDocument()
  expect(onGripKeyDown).not.toHaveBeenCalled()
  await userEvent.keyboard('{Escape}')

  await userEvent.keyboard(' ')
  expect(onGripKeyDown).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('T06.03 TaskCard hands Space to onGripKeyDown before preventing its default (dnd-kit ignores a prevented key)', async () => {
  const seen: boolean[] = []
  render(<TaskCard title="Write the plan" moveMenu={moveMenu} onGripKeyDown={(e) => seen.push(e.defaultPrevented)} />)
  screen.getByRole('button', { name: 'Move Write the plan' }).focus()
  await userEvent.keyboard(' ')
  expect(seen).toEqual([false])
})

test('T03.06 TaskCard choosing a Move menu item calls it', async () => {
  const onSelect = vi.fn()
  render(<TaskCard title="Task" moveMenu={[{ label: 'Move to top', onSelect }]} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move Task' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Move to top' }))
  expect(onSelect).toHaveBeenCalledTimes(1)
})

test('T03.06 TaskCard grip without a menu reports keys to onGripKeyDown', async () => {
  const onGripKeyDown = vi.fn()
  render(<TaskCard title="Task" onGripKeyDown={onGripKeyDown} />)
  await userEvent.tab()
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'Move Task' })).toHaveFocus()
  await userEvent.keyboard(' ')
  expect(onGripKeyDown).toHaveBeenCalledTimes(1)
})

test('T03.06 TaskCard readOnly has no grip and no action button, even with an action and a menu (negative)', () => {
  const { container } = render(<TaskCard title="Archived task" status="done" action="open" moveMenu={moveMenu} readOnly />)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()
  expect(screen.queryByRole('button', { name: /Open conversation/ })).toBeNull()
  expect(container.querySelector('.cc-task')).toHaveClass('cc-task--readonly')
})

test('T03.06 TaskCard live lines: working and waiting show a dot, idle a clock, error an alert; the line is not a live region', () => {
  const { container, rerender } = render(<TaskCard title="Task" status="progress" claude live="Editing the login form" />)
  expect(container.querySelector('.cc-task__live--progress .cc-live--progress')).not.toBeNull()
  expect(container.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  expect(screen.getByText('Claude')).toBeInTheDocument()
  rerender(<TaskCard title="Task" status="waiting" live="Waiting for you" />)
  expect(container.querySelector('.cc-task__live--waiting .cc-live--waiting')).not.toBeNull()
  rerender(<TaskCard title="Task" live="Launching in the desktop app" liveTone="idle" />)
  expect(container.querySelector('.cc-task__live--idle svg')).not.toBeNull()
  expect(container.querySelector('.cc-live')).toBeNull()
  rerender(<TaskCard title="Task" live="Could not start" liveTone="error" action="retry" />)
  expect(container.querySelector('.cc-task__live--error svg')).not.toBeNull()
})

test('T03.06 TaskCard shows the question, the project and the dragging look', () => {
  const { container } = render(<TaskCard title="Task" question="Which provider?" project={{ name: 'Acme portal', color: 'teal' }} dragging />)
  expect(screen.getByText('Which provider?').closest('p')).toHaveClass('cc-task__question')
  expect(screen.getByText('Acme portal')).toBeInTheDocument()
  expect(container.querySelector('.cc-task')).toHaveClass('cc-task--dragging')
})

test('T03.06 TaskCard loading is a busy skeleton with no buttons (negative)', () => {
  const { container } = render(<TaskCard title="" loading action="start" />)
  expect(container.querySelector('article')).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelector('.cc-skel')).not.toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.06 TaskCard has no axe violations in its states', async () => {
  const { container } = render(
    <div>
      <TaskCard title="Respond to the review" status="waiting" claude live="Waiting for you" question="Which provider?" project={{ name: 'Acme', color: 'teal' }} due="Oct 19" dueState="late" dueLate="2 d late" priority="high" action="respond" moveMenu={moveMenu} />
      <TaskCard title="Archived" status="done" readOnly />
      <TaskCard title="" loading />
    </div>,
  )
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.14 TaskCard clamped title and question keep the full text in title and, for the title, in the accessible name', async () => {
  const title = 'Migrate every customer account to the new single sign-on provider and keep the old login working until the cut-over date is agreed with the support team and the sales and IT teams.'
  const question = 'Should the old login stay available for customers who have not moved yet? '.repeat(27).slice(0, 2000).trim()
  const { container } = render(<TaskCard title={title} status="waiting" question={question} due="Oct 19" dueState="late" dueLate="2 d late" priority="high" action="respond" onOpen={() => {}} onAction={() => {}} />)
  const open = screen.getByRole('button', { name: (name) => name.startsWith(`${title}, Waiting`) })
  const text = open.querySelector('.cc-task__titletext')!
  expect(text).toHaveAttribute('title', title)
  expect(text).toHaveTextContent(title)
  const q = container.querySelector('.cc-task__question')!
  expect(q).toHaveAttribute('title', question)
  expect(q.querySelector('.cc-task__questiontext')).toHaveTextContent(question)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.14 TaskCard without a question has no question block (negative)', () => {
  const { container } = render(<TaskCard title="Plain" status="pending" onOpen={() => {}} />)
  expect(container.querySelector('.cc-task__question')).toBeNull()
})

test('T07.08 TaskCard never shows the [NEEDS INPUT] marker in the question (AC 5)', () => {
  const { container } = render(<TaskCard title="Task" status="waiting" question={'Choose a retry policy?\n[NEEDS INPUT]'} />)
  const q = container.querySelector('.cc-task__question')!
  expect(q).toHaveTextContent('Choose a retry policy?')
  expect(q).not.toHaveTextContent('NEEDS INPUT')
  expect(q.getAttribute('title')).not.toContain('NEEDS INPUT')
})
