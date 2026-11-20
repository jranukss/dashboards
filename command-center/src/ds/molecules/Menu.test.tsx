import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Menu, type MenuItem } from './Menu'

function items(onSelect = vi.fn()): MenuItem[] {
  return [
    { heading: 'Move to' },
    { label: 'Pending', icon: 'pen', onSelect },
    { label: 'In progress', hint: 'P', onSelect },
    { label: 'Review', disabled: true },
    { separator: true },
    { label: 'Delete task', icon: 'trash', danger: true, onSelect },
  ]
}

test('T03.04 Menu closed is a menu button: aria-haspopup="menu", aria-expanded false, named by label', async () => {
  const { container } = render(<Menu label="More actions" icon="dots" items={items()} />)
  const button = screen.getByRole('button', { name: 'More actions' })
  expect(button).toHaveAttribute('aria-haspopup', 'menu')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(button).toHaveAttribute('title', 'More actions')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 a Menu with children is a labelled button with a chevron', () => {
  render(<Menu label="Options" items={items()}>Weekly options</Menu>)
  const button = screen.getByRole('button', { name: 'Weekly options' })
  expect(button).toHaveAttribute('aria-haspopup', 'menu')
  expect(button.querySelectorAll('svg')).toHaveLength(1)
})

test('T03.04 Enter opens the menu on its first item; items are menuitems named by label, headings and separators are not', async () => {
  const { container } = render(<Menu label="Move" icon="grip" items={items()} align="end" />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  const button = screen.getByRole('button', { name: 'Move' })
  expect(button).toHaveAttribute('aria-expanded', 'true')
  const menu = screen.getByRole('menu', { name: 'Move' })
  expect(menu).toHaveClass('cc-menu__list--end')
  expect(button).toHaveAttribute('aria-controls', menu.id)
  expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Pending', 'In progressP', 'Review', 'Delete task'])
  expect(screen.getByRole('menuitem', { name: 'Pending' })).toHaveFocus()
  expect(screen.getByRole('menuitem', { name: 'Review' })).toBeDisabled()
  expect(screen.getByRole('menuitem', { name: 'Delete task' })).toHaveClass('cc-menu__item--danger')
  expect(screen.getByRole('separator')).toBeInTheDocument()
  expect(screen.getAllByRole('menuitem').every((m) => m.getAttribute('tabindex') === '-1')).toBe(true)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 arrows move between enabled items and wrap, Home and End jump (disabled items are skipped)', async () => {
  render(<Menu label="Move" icon="grip" items={items()} />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}{ArrowDown}')
  expect(screen.getByRole('menuitem', { name: /In progress/ })).toHaveFocus()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('menuitem', { name: 'Delete task' })).toHaveFocus()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('menuitem', { name: 'Pending' })).toHaveFocus()
  await userEvent.keyboard('{ArrowUp}')
  expect(screen.getByRole('menuitem', { name: 'Delete task' })).toHaveFocus()
  await userEvent.keyboard('{Home}')
  expect(screen.getByRole('menuitem', { name: 'Pending' })).toHaveFocus()
  await userEvent.keyboard('{End}')
  expect(screen.getByRole('menuitem', { name: 'Delete task' })).toHaveFocus()
})

test('T03.04 Escape closes the menu and returns focus to the menu button (keeps the key from the page)', async () => {
  const outer = vi.fn()
  render(
    <div onKeyDown={outer}>
      <Menu label="Move" icon="grip" items={items()} />
    </div>,
  )
  await userEvent.tab()
  await userEvent.keyboard('{Enter}{ArrowDown}{ArrowDown}')
  outer.mockClear()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveAttribute('aria-expanded', 'false')
  expect(outer).not.toHaveBeenCalled()
})

test('T03.04 choosing an item runs onSelect, closes the menu and returns focus', async () => {
  const onSelect = vi.fn()
  render(<Menu label="Move" icon="grip" items={items(onSelect)} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move' }))
  await userEvent.click(screen.getByRole('menuitem', { name: /In progress/ }))
  expect(onSelect).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveFocus()
})

test('T03.04 Enter on a focused item selects it (negative: a disabled item does nothing)', async () => {
  const onSelect = vi.fn()
  render(<Menu label="Move" icon="grip" items={items(onSelect)} />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}{Enter}')
  expect(onSelect).toHaveBeenCalledTimes(1)
  await userEvent.keyboard('{Enter}')
  await userEvent.click(screen.getByRole('menuitem', { name: 'Review' }))
  expect(onSelect).toHaveBeenCalledTimes(1)
})

test('T03.04 ArrowDown on the closed button opens on the first item, ArrowUp on the last', async () => {
  render(<Menu label="Move" icon="grip" items={items()} />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('menuitem', { name: 'Pending' })).toHaveFocus()
  await userEvent.keyboard('{Escape}{ArrowUp}')
  expect(screen.getByRole('menuitem', { name: 'Delete task' })).toHaveFocus()
})

test('T03.04 Tab closes the menu and moves on; so does focus going elsewhere', async () => {
  render(
    <>
      <Menu label="Move" icon="grip" items={items()} />
      <button>after</button>
    </>,
  )
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  await userEvent.tab()
  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  await userEvent.click(screen.getByRole('button', { name: 'Move' }))
  expect(screen.getByRole('menu')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'after' }))
  expect(screen.queryByRole('menu')).toBeNull()
})

test('T03.04 clicking the button again closes the menu', async () => {
  render(<Menu label="Move" icon="grip" items={items()} />)
  const button = screen.getByRole('button', { name: 'Move' })
  await userEvent.click(button)
  expect(screen.getByRole('menu')).toBeInTheDocument()
  await userEvent.click(button)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('T03.04 the grip hooks: triggerRole, triggerTitle, triggerClassName, and onTriggerKeyDown can claim a key', async () => {
  const claim = vi.fn((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') e.preventDefault()
  })
  render(<Menu label="Move task" icon="grip" size="sm" variant="ghost" triggerRole="draggable" triggerTitle="Drag to move, or click for options" triggerClassName="cc-task__grip" onTriggerKeyDown={claim} items={items()} />)
  const button = screen.getByRole('button', { name: 'Move task' })
  expect(button).toHaveAttribute('aria-roledescription', 'draggable')
  expect(button).toHaveAttribute('title', 'Drag to move, or click for options')
  expect(button).toHaveClass('cc-task__grip', 'cc-btn--sm', 'cc-btn--ghost')
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  expect(claim).toHaveBeenCalled()
  expect(screen.queryByRole('menu')).toBeNull()
  await userEvent.keyboard('{Enter}')
  expect(screen.getByRole('menu')).toBeInTheDocument()
})

test('T03.04 defaultOpen shows the menu without taking focus', () => {
  render(<Menu label="Move" icon="grip" items={items()} defaultOpen />)
  expect(screen.getByRole('menu')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveAttribute('aria-expanded', 'true')
  expect(document.body).toHaveFocus()
})

test('T03.12 the open list is a portal on document.body, outside the clipping ancestor, with the portal styles', async () => {
  const { container } = render(
    <div style={{ overflow: 'hidden' }}>
      <Menu label="Move" icon="grip" items={items()} />
    </div>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Move' }))
  const menu = screen.getByRole('menu', { name: 'Move' })
  expect(container.contains(menu)).toBe(false)
  expect(menu.closest('.cc-menu__portal')?.parentElement).toBe(document.body)
  expect(menu).toHaveClass('cc-menu__list--fixed')
  expect(menu.style.top).not.toBe('')
  expect(menu.style.left).not.toBe('')
})

test('T03.12 moving focus between items of the portal list keeps it open; arrows, Escape and focus return still work', async () => {
  const { container } = render(<Menu label="Move" icon="grip" items={items()} />)
  await userEvent.click(screen.getByRole('button', { name: 'Move' }))
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('menu')).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: /In progress/ })).toHaveFocus()
  expect(screen.getByRole('menu')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveFocus()
  expect(container.querySelector('[role="menu"]')).toBeNull()
})

test('T03.12 the list is removed from the body on close and a resize while open repositions it', async () => {
  render(<Menu label="Move" icon="grip" items={items()} />)
  const button = screen.getByRole('button', { name: 'Move' })
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ top: 10, left: 20, right: 52, bottom: 42, width: 32, height: 32, x: 20, y: 10, toJSON: () => ({}) })
  await userEvent.click(button)
  const menu = screen.getByRole('menu')
  expect(menu.style.top).toBe('46px')
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ top: 60, left: 20, right: 52, bottom: 92, width: 32, height: 32, x: 20, y: 60, toJSON: () => ({}) })
  window.dispatchEvent(new Event('resize'))
  expect(menu.style.top).toBe('96px')
  await userEvent.click(button)
  expect(document.body.querySelector('[role="menu"]')).toBeNull()
})

const modes: MenuItem[] = [
  { heading: 'Permissions' },
  { label: 'Ask', desc: 'Asks before every change', checked: false },
  { label: 'Accept edits', desc: 'Edits files without asking', checked: true },
  { label: 'Plan', desc: 'Plans first', checked: false },
]

test('T16.10 checked items are menuitemradio with aria-checked, a check mark and a second line, and take focus on open', async () => {
  const { container } = render(<Menu label="Accept edits" icon="lock" showLabel triggerLabel="Accept edits, permission mode" items={modes} />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  const radios = screen.getAllByRole('menuitemradio')
  expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
  expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
  expect(screen.getByRole('menuitemradio', { name: /Accept edits/ })).toHaveFocus()
  expect(radios[1].querySelector('.cc-menu__check svg')).not.toBeNull()
  expect(radios[0].querySelector('.cc-menu__check svg')).toBeNull()
  expect(radios[0].querySelector('.cc-menu__desc')).toHaveTextContent('Asks before every change')
  await userEvent.keyboard('{End}')
  expect(radios[2]).toHaveFocus()
  await userEvent.keyboard('{Home}')
  expect(radios[0]).toHaveFocus()
  await userEvent.keyboard('{Escape}')
  expect(screen.getByRole('button', { name: /Accept edits/ })).toHaveFocus()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.10 ArrowDown and a click also open on the checked item; choosing a radio returns focus to the button', async () => {
  const onSelect = vi.fn()
  render(<Menu label="Mode" items={[{ label: 'A', checked: false }, { label: 'B', checked: true, onSelect }]} />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('menuitemradio', { name: 'B' })).toHaveFocus()
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByRole('button', { name: 'Mode' }))
  expect(screen.getByRole('menuitemradio', { name: 'B' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(onSelect).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Mode' })).toHaveFocus()
})

test('T16.10 with no checked item, opening focuses the first item', async () => {
  render(<Menu label="Move" icon="grip" items={items()} />)
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  expect(screen.getByRole('menuitem', { name: 'Pending' })).toHaveFocus()
})

test('T16.10 placement up opens the list above the trigger and inside the window', async () => {
  render(<Menu label="Model" placement="up" items={[{ label: 'Sonnet', checked: true }, { label: 'Opus', checked: false }]} />)
  const button = screen.getByRole('button', { name: 'Model' })
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ top: 600, left: 20, right: 120, bottom: 632, width: 100, height: 32, x: 20, y: 600, toJSON: () => ({}) })
  await userEvent.click(button)
  const menu = screen.getByRole('menu')
  expect(menu).toHaveClass('cc-menu__list--up')
  expect(parseFloat(menu.style.top)).toBeLessThan(600)
  expect(parseFloat(menu.style.top)).toBeGreaterThanOrEqual(8)
})

test('T16.10 triggerLabel is the button name and starts with the visible text', () => {
  render(<Menu label="Accept edits" icon="lock" showLabel triggerLabel="Accept edits, permission mode" items={modes} />)
  const button = screen.getByRole('button', { name: 'Accept edits, permission mode' })
  expect(button).toHaveTextContent('Accept edits')
  expect(button.querySelectorAll('svg')).toHaveLength(2)
})

test('T16.10 a disabled trigger cannot open the list', async () => {
  render(<Menu label="Model" disabled items={modes} />)
  const button = screen.getByRole('button', { name: 'Model' })
  expect(button).toBeDisabled()
  await userEvent.click(button)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('T16.10 onTriggerKeyDown can swallow Space so the menu stays closed (the grip starts a drag)', async () => {
  const onKeyDown = vi.fn((e: React.KeyboardEvent) => {
    if (e.key === ' ') e.preventDefault()
  })
  render(<Menu label="Move task" icon="grip" onTriggerKeyDown={onKeyDown} items={items()} />)
  await userEvent.tab()
  await userEvent.keyboard(' ')
  expect(onKeyDown).toHaveBeenCalled()
  expect(screen.queryByRole('menu')).toBeNull()
})
