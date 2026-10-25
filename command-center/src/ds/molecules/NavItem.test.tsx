import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { NavItem } from './NavItem'

test('T03.04 NavItem with href is a link; the active one has aria-current="page"', async () => {
  const { container } = render(
    <nav aria-label="Main">
      <NavItem label="Home" icon="home" href="#/" active />
      <NavItem label="Tasks" icon="notes" href="#/tasks" />
    </nav>,
  )
  const home = screen.getByRole('link', { name: 'Home' })
  expect(home).toHaveAttribute('aria-current', 'page')
  expect(home).toHaveClass('cc-nav', 'cc-focus')
  expect(home.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByRole('link', { name: 'Tasks' })).not.toHaveAttribute('aria-current')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.11 name includes the visible count and its meaning', async () => {
  const { container } = render(
    <nav aria-label="Main">
      <NavItem label="Playground" color="teal" meta={5} metaLabel="open tasks" href="#/p" />
      <NavItem label="Due dates" icon="calendar" meta={2} metaLabel="due today or overdue" metaTone="danger" href="#/due" />
      <NavItem label="Inbox" icon="notes" href="#/inbox" />
    </nav>,
  )
  expect(screen.getByRole('link', { name: 'Playground 5 open tasks' })).toBeInTheDocument()
  const due = screen.getByRole('link', { name: 'Due dates 2 due today or overdue' })
  const meta = due.querySelector('.cc-nav__meta')!
  expect(meta).toHaveClass('cc-nav__meta--danger', 'mono-sm')
  expect(meta).not.toHaveAttribute('aria-hidden')
  expect(meta).toHaveTextContent('2')
  const alert = meta.querySelector('svg')!
  expect(alert).toHaveAttribute('aria-hidden', 'true')
  expect(due.querySelector('.cc-sr')).toHaveTextContent('due today or overdue')
  expect(due.lastElementChild).toHaveClass('cc-sr')
  const plain = screen.getByRole('link', { name: 'Inbox' })
  expect(plain.querySelector('.cc-sr')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 a project NavItem shows a ColorDot, and a faded one is dimmed', () => {
  render(<NavItem label="Old site" color="rose" faded href="#/old" title="Old site: full name" />)
  const link = screen.getByRole('link', { name: 'Old site' })
  expect(link).toHaveAttribute('title', 'Old site: full name')
  expect(link.querySelector('.cc-dot')).toHaveStyle({ opacity: '0.45' })
  expect(link.querySelector('svg')).toBeNull()
})

test('T03.04 a disclosure NavItem is a button with aria-expanded and aria-controls', async () => {
  const onClick = vi.fn()
  render(<NavItem label="Archived projects" icon="chevron" meta={3} metaLabel="archived" muted expanded={false} controls="archived" onClick={onClick} />)
  const button = screen.getByRole('button', { name: 'Archived projects 3 archived' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(button).toHaveAttribute('aria-controls', 'archived')
  expect(button).toHaveClass('cc-nav--muted')
  await userEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('T03.04 a NavItem without expanded has no aria-expanded and no count (negative)', () => {
  render(<NavItem label="New project" icon="plus" muted onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'New project' })).not.toHaveAttribute('aria-expanded')
  expect(document.querySelector('.cc-nav__meta')).toBeNull()
})

test('T03.04 a text note is not mono and, with no metaLabel, stays visible to assistive tech', () => {
  render(<NavItem label="Claude CLI" icon="spark" meta="off" href="#/s" />)
  const link = screen.getByRole('link', { name: 'Claude CLI off' })
  const meta = link.querySelector('.cc-nav__meta')!
  expect(meta).toHaveClass('caption')
  expect(meta).not.toHaveAttribute('aria-hidden')
})
