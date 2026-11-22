import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import type { MenuItem } from '../molecules/Menu'
import { SessionHeader, type SessionHeaderProps } from './SessionHeader'

const crumbs = [
  { label: 'Playground', href: '/projects/p-playground', color: 'teal' },
  { label: 'Claude sessions', href: '/projects/p-playground/claude' },
  { label: 'Fix the login copy' },
]
const menu = (working: boolean): MenuItem[] => [
  ...(working ? [{ label: 'Stop', icon: 'stop' as const }] : []),
  { label: 'Open folder', icon: 'folder' },
  { label: 'Close', icon: 'close' },
]

/** A page's rename logic around the header: blur saves, an empty title reverts. */
function Live(props: Partial<SessionHeaderProps> & { onSaved?: (t: string) => void }) {
  const { onSaved, ...rest } = props
  const [title, setTitle] = useState('Fix the login copy')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  return (
    <SessionHeader
      title={title}
      crumbs={crumbs}
      menu={menu(false)}
      {...rest}
      editing={editing}
      draft={draft}
      onDraftChange={(e) => setDraft(e.target.value)}
      onRename={() => {
        setDraft(title)
        setEditing(true)
      }}
      onCommit={() => {
        const next = draft.trim()
        if (next) {
          setTitle(next)
          onSaved?.(next)
        }
        setEditing(false)
      }}
      onCancel={() => setEditing(false)}
    />
  )
}

test('T16.09 landmarks and names: header, breadcrumb nav, focusable h1, View radio group, menu', async () => {
  const { container } = render(<SessionHeader title="Fix the login copy" crumbs={crumbs} state="working" activity="Editing calc.py" folder="acme-portal" fullFolder="C:/projects/acme-portal" menu={menu(true)} />)
  expect(screen.getByRole('banner')).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'Session location' })
  expect(within(nav).getByRole('link', { name: 'Playground' })).toHaveAttribute('href', '/projects/p-playground')
  expect(within(nav).getByText('Fix the login copy')).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('heading', { level: 1, name: 'Fix the login copy' })).toHaveAttribute('tabindex', '-1')
  const view = screen.getByRole('radiogroup', { name: 'View' })
  expect(within(view).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Chat', 'Terminal'])
  expect(screen.getByRole('button', { name: 'Session options' })).toHaveAttribute('aria-haspopup', 'menu')
  expect(screen.getByText('Working')).toBeInTheDocument()
  expect(screen.getByText('acme-portal').closest('span')).toHaveAttribute('title', 'C:/projects/acme-portal')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.09 DOM order is location, title, View and menu, then state and folder', () => {
  const { container } = render(<SessionHeader title="T" crumbs={crumbs} state="idle" folder="f" menu={menu(false)} />)
  const parts = Array.from(container.querySelector('header')!.children).map((c) => c.className.split(' ')[0])
  expect(parts).toEqual(['cc-head__crumb', 'cc-shead__titlerow', 'cc-shead__actions', 'cc-shead__meta'])
})

test('T16.09 the menu has Stop only while working, then Open folder and Close, and Delete session when given', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<SessionHeader title="T" menu={menu(true)} />)
  await user.click(screen.getByRole('button', { name: 'Session options' }))
  expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Stop', 'Open folder', 'Close'])
  await user.keyboard('{Escape}')
  rerender(<SessionHeader title="T" menu={[...menu(false), { label: 'Delete session', icon: 'trash', danger: true }]} />)
  await user.click(screen.getByRole('button', { name: 'Session options' }))
  expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Open folder', 'Close', 'Delete session'])
})

test('T16.09 no menu button when there are no menu items', () => {
  render(<SessionHeader title="T" />)
  expect(screen.queryByRole('button', { name: 'Session options' })).toBeNull()
})

test('T16.09 the View switch reports the other view', async () => {
  const user = userEvent.setup()
  const onViewChange = vi.fn()
  render(<SessionHeader title="T" onViewChange={onViewChange} />)
  expect(screen.getByRole('radio', { name: 'Chat' })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: 'Terminal' }))
  expect(onViewChange).toHaveBeenCalledWith('terminal')
})

test('T16.09 title edit: the pen opens a named field, blur saves', async () => {
  const user = userEvent.setup()
  const onSaved = vi.fn()
  render(<Live onSaved={onSaved} />)
  await user.click(screen.getByRole('button', { name: 'Edit title' }))
  const field = screen.getByRole('textbox', { name: 'Session title' })
  expect(field).toHaveFocus()
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  await user.clear(field)
  await user.type(field, 'New name')
  await user.tab()
  expect(onSaved).toHaveBeenCalledWith('New name')
  expect(screen.getByRole('heading', { level: 1, name: 'New name' })).toBeInTheDocument()
})

test('T16.09 title edit: Escape reverts without saving and focus returns to the pen', async () => {
  const user = userEvent.setup()
  const onSaved = vi.fn()
  render(<Live onSaved={onSaved} />)
  await user.click(screen.getByRole('button', { name: 'Edit title' }))
  await user.clear(screen.getByRole('textbox', { name: 'Session title' }))
  await user.type(screen.getByRole('textbox', { name: 'Session title' }), 'Throw away')
  await user.keyboard('{Escape}')
  expect(onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole('heading', { level: 1, name: 'Fix the login copy' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Edit title' })).toHaveFocus()
})

test('T16.09 title edit: an empty title reverts', async () => {
  const user = userEvent.setup()
  const onSaved = vi.fn()
  render(<Live onSaved={onSaved} />)
  await user.click(screen.getByRole('button', { name: 'Edit title' }))
  await user.clear(screen.getByRole('textbox', { name: 'Session title' }))
  await user.tab()
  expect(onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole('heading', { level: 1, name: 'Fix the login copy' })).toBeInTheDocument()
})

test('T16.09 read-only hides the pen and locks View', async () => {
  const user = userEvent.setup()
  const onViewChange = vi.fn()
  render(<SessionHeader title="T" readOnly onViewChange={onViewChange} />)
  expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
  expect(screen.getByRole('radiogroup', { name: 'View' })).toHaveAttribute('aria-disabled', 'true')
  await user.click(screen.getByRole('radio', { name: 'Terminal' }))
  expect(onViewChange).not.toHaveBeenCalled()
})

test('T16.09 every state has no axe violations', async () => {
  const states: SessionHeaderProps[] = [
    { title: 'Working', crumbs, state: 'working', pulse: true, activity: 'Editing calc.py', folder: 'acme', menu: menu(true) },
    { title: 'Waiting', crumbs, state: 'waiting', menu: menu(false) },
    { title: 'Idle', crumbs, state: 'idle' },
    { title: 'Stopped', crumbs, state: 'stopped' },
    { title: 'Editing', crumbs, editing: true, draft: 'Editing' },
    { title: 'Read-only', crumbs, readOnly: true, viewDisabled: true },
    { title: 'x'.repeat(300), crumbs, folder: 'f'.repeat(200) },
  ]
  for (const props of states) {
    const { container, unmount } = render(<SessionHeader {...props} />)
    expect(await axe(container)).toHaveNoViolations()
    unmount()
  }
})

test('T16.02 disabledViews disables just that view with its reason as the title; the switch stays focusable', async () => {
  const user = userEvent.setup()
  const onViewChange = vi.fn()
  render(<SessionHeader title="Fix the login copy" crumbs={crumbs} onViewChange={onViewChange} disabledViews={{ terminal: 'Comes with the terminal view' }} />)
  expect(screen.getByRole('radio', { name: 'Terminal' })).toBeDisabled()
  expect(screen.getByRole('radio', { name: 'Terminal' })).toHaveAttribute('title', 'Comes with the terminal view')
  expect(screen.getByRole('radio', { name: 'Chat' })).toBeEnabled()
  screen.getByRole('radio', { name: 'Chat' }).focus()
  await user.keyboard('{ArrowRight}')
  expect(onViewChange).not.toHaveBeenCalled()
  expect(screen.getByRole('radio', { name: 'Chat' })).toHaveFocus()
})

test('T16.02 hideView leaves the View switch out (an archived project has no switch); the menu and links stay', () => {
  render(<SessionHeader title="Old" crumbs={crumbs} hideView readOnly menu={menu(false)} />)
  expect(screen.queryByRole('radiogroup', { name: 'View' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Session options' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Playground' })).toBeInTheDocument()
})

test('T16.02 the rename pen is there only when the page can rename (negative: no dead button)', () => {
  const { rerender } = render(<SessionHeader title="Fix" crumbs={crumbs} />)
  expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
  rerender(<SessionHeader title="Fix" crumbs={crumbs} onRename={() => {}} />)
  expect(screen.getByRole('button', { name: 'Edit title' })).toBeInTheDocument()
})
