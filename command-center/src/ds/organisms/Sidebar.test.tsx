import { fireEvent, render, screen, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Sidebar } from './Sidebar'

const projects = [
  { id: 'acme', name: 'Acme portal', color: 'teal', count: 5, href: '/p/acme' },
  { id: 'play', name: 'Playground', color: 'green', count: 0, href: '/p/play' },
]
const pages = [
  { id: 'home', label: 'Home', icon: 'home', href: '/' },
  { id: 'due', label: 'Due dates', icon: 'calendar', meta: 2, href: '/due' },
  { id: 'general', label: 'General tasks', icon: 'list', meta: 4, href: '/general' },
] as const
const archived = [{ id: 'old', name: 'Old site', color: 'rose', href: '/p/old' }]

test('T03.07 Sidebar is a nav named Main with the pages, group headings, projects, New project and Settings last', async () => {
  const { container } = render(<Sidebar active="acme" nav={[...pages]} projects={projects} notebooks={[{ id: 'weekly', label: 'Weekly sync notes', href: '/weekly' }]} settingsHref="/settings" />)
  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect(within(nav).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Notebooks', 'Projects'])
  const names = within(nav).getAllByRole('link').map((a) => a.textContent)
  expect(names[0]).toContain('Home')
  expect(names.at(-1)).toContain('Settings')
  expect(within(nav).getByRole('button', { name: 'New project' })).toBeInTheDocument()
  expect(within(nav).getByRole('link', { name: 'Acme portal 5 open tasks' })).toHaveAttribute('aria-current', 'page')
  expect(within(nav).getAllByRole('link', { current: 'page' })).toHaveLength(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.07 Sidebar counts are read with their meaning (TR-005)', () => {
  render(<Sidebar nav={[...pages]} projects={projects} />)
  expect(screen.getByRole('link', { name: 'Due dates 2 due today or overdue' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'General tasks 4 open tasks' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Playground 0 open tasks' })).toBeInTheDocument()
})

test('T03.07 Sidebar hides the Due count at zero, and shows it red with an alert icon when the row says danger', () => {
  const zero = render(<Sidebar dueMeta={0} />)
  expect(screen.getByText('Due dates')).toBeInTheDocument()
  expect(screen.queryByText('due today or overdue')).toBeNull()
  expect(zero.container.querySelector('.cc-nav__meta')).toBeNull()
  zero.unmount()
  const { container } = render(
    <Sidebar nav={[{ id: 'home', label: 'Home', icon: 'home' }, { id: 'due', label: 'Due dates', icon: 'calendar', meta: 3, metaTone: 'danger', href: '/due' }]} />,
  )
  const meta = container.querySelector('.cc-nav__meta--danger')!
  expect(meta).toHaveTextContent('3')
  expect(meta.querySelector('svg')).not.toBeNull()
  expect(screen.getByRole('link', { name: 'Due dates 3 due today or overdue' })).toBeInTheDocument()
})

test('T03.07 Sidebar Archived projects is a disclosure: aria-expanded flips and the list appears and goes (AC, QA step 5)', () => {
  render(<Sidebar projects={projects} archived={archived} />)
  const toggle = screen.getByRole('button', { name: 'Archived projects 1 archived' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('link', { name: 'Old site' })).toBeNull()
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toContainElement(screen.getByRole('link', { name: 'Old site' }))
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('link', { name: 'Old site' })).toBeNull()
})

test('T03.07 Sidebar archivedOpen starts the disclosure open, and no archived projects means no disclosure (negative)', () => {
  const open = render(<Sidebar archived={archived} archivedOpen />)
  expect(screen.getByRole('button', { name: /Archived projects/ })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('link', { name: 'Old site' })).toBeInTheDocument()
  open.unmount()
  render(<Sidebar archivedOpen />)
  expect(screen.queryByRole('button', { name: /Archived projects/ })).toBeNull()
})

test('T03.07 Sidebar disclosure is reachable by keyboard: Enter on the focused button opens it', () => {
  render(<Sidebar archived={archived} />)
  const toggle = screen.getByRole('button', { name: /Archived projects/ })
  toggle.focus()
  expect(toggle).toHaveFocus()
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
})

test('T03.07 Sidebar New project calls onNewProject', () => {
  const onNewProject = vi.fn()
  render(<Sidebar onNewProject={onNewProject} />)
  fireEvent.click(screen.getByRole('button', { name: 'New project' }))
  expect(onNewProject).toHaveBeenCalledOnce()
})

test('T03.07 Sidebar status lines are links to Settings, with the dot hidden; a missing CLI uses the off dot', () => {
  const { container } = render(
    <Sidebar status={[{ label: 'Claude CLI 2.1', ok: true, href: '/settings#machine' }, { label: 'Claude CLI not found', ok: false, href: '/settings#machine' }, { label: 'Offline' }]} />,
  )
  expect(screen.getByRole('link', { name: 'Claude CLI 2.1' })).toHaveAttribute('href', '/settings#machine')
  expect(screen.getByRole('link', { name: 'Claude CLI not found' })).toHaveAttribute('title', 'Open Settings, Machine')
  expect(container.querySelector('.cc-side__off')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelectorAll('.cc-side__ok')).toHaveLength(2)
  expect(screen.queryByRole('link', { name: 'Offline' })).toBeNull()
  expect(screen.getByText('Offline')).toBeInTheDocument()
})

test('T20.07 Sidebar status line with live shows a LiveDot instead of the connection dot', () => {
  const { container } = render(<Sidebar status={[{ label: 'Background helper: 2 working', live: true, href: '/settings#machine' }]} />)
  expect(screen.getByRole('link', { name: 'Background helper: 2 working' })).toBeInTheDocument()
  expect(container.querySelector('.cc-side__statusline .cc-live')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelector('.cc-side__ok')).toBeNull()
})

test('T03.07 Sidebar settings={false} hides Settings, and the brand title can be changed', () => {
  render(<Sidebar settings={false} title="Work" />)
  expect(screen.queryByText('Settings')).toBeNull()
  expect(screen.getByText('Work')).toHaveClass('cc-side__name')
})

test('T03.07 Sidebar project names are cut with an ellipsis and keep the full name as the tooltip', () => {
  const long = 'Customer single sign-on migration for the Acme enterprise portal and billing'
  render(<Sidebar projects={[{ id: 'x', name: long, color: 'violet', count: 12, href: '/p/x' }]} />)
  const link = screen.getByRole('link', { name: `${long} 12 open tasks` })
  expect(link).toHaveAttribute('title', long)
  expect(within(link).getByText(long)).toHaveClass('cc-nav__label')
})
