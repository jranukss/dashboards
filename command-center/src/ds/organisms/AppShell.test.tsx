import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { AppShell } from './AppShell'

const sidebar = (
  <nav aria-label="Main">
    <a href="/">Home</a>
  </nav>
)

test('T03.10 AppShell has the nav, main#cc-main, the sidebar and the page, and no axe violations', async () => {
  const { container } = render(<AppShell sidebar={sidebar} banner={<div role="status">Archived</div>}><h1>Home</h1></AppShell>)
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  const main = screen.getByRole('main')
  expect(main).toHaveAttribute('id', 'cc-main')
  expect(main).toContainElement(screen.getByRole('heading', { name: 'Home' }))
  expect(main.firstElementChild).toHaveTextContent('Archived')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.10 AppShell: "Skip to content" is the first Tab stop and moves focus to main', async () => {
  const user = userEvent.setup()
  render(<AppShell sidebar={sidebar}><p>Page</p></AppShell>)
  await user.tab()
  const skip = screen.getByRole('link', { name: 'Skip to content' })
  expect(skip).toHaveFocus()
  expect(skip).toHaveAttribute('href', '#cc-main')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('main')).toHaveFocus()
})

test('T03.10 AppShell: the Menu button names the state with aria-expanded and aria-controls the sidebar', async () => {
  const user = userEvent.setup()
  const onMenuToggle = vi.fn()
  render(<AppShell sidebar={sidebar} onMenuToggle={onMenuToggle}>Page</AppShell>)
  const menu = screen.getByRole('button', { name: 'Menu' })
  expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(menu).toHaveAttribute('aria-controls', 'cc-shell-side')
  expect(document.getElementById('cc-shell-side')).toContainElement(screen.getByRole('navigation'))
  await user.click(menu)
  expect(menu).toHaveAttribute('aria-expanded', 'true')
  expect(onMenuToggle).toHaveBeenLastCalledWith(true)
  await user.click(menu)
  expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(onMenuToggle).toHaveBeenLastCalledWith(false)
})

test('T03.10 AppShell: menuOpen controls the state, and the title shows in the top bar', () => {
  const { container, rerender } = render(<AppShell sidebar={sidebar} menuOpen title="Acme">Page</AppShell>)
  expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'true')
  expect(container.firstElementChild).toHaveClass('cc-shell--menu')
  expect(container.querySelector('.cc-side__name')).toHaveTextContent('Acme')
  rerender(<AppShell sidebar={sidebar} menuOpen={false}>Page</AppShell>)
  expect(container.firstElementChild).not.toHaveClass('cc-shell--menu')
  expect(container.querySelector('.cc-side__name')).toHaveTextContent('Command Center')
})

test('T03.10 AppShell: Escape and a scrim click close the open menu, and Escape returns focus to the Menu button', async () => {
  const user = userEvent.setup()
  function Controlled() {
    const [open, setOpen] = useState(false)
    return <AppShell sidebar={sidebar} menuOpen={open} onMenuToggle={setOpen}>Page</AppShell>
  }
  const { container } = render(<Controlled />)
  const menu = screen.getByRole('button', { name: 'Menu' })
  await user.click(menu)
  await user.keyboard('{Escape}')
  expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(menu).toHaveFocus()
  await user.click(menu)
  await user.click(container.querySelector('.cc-shell__scrim') as HTMLElement)
  expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(container.querySelector('.cc-shell__scrim')).toBeNull()
})

test('T04.04 AppShell: scrim click closes the overlay and focuses the Menu button, never the body', async () => {
  const user = userEvent.setup()
  const { container } = render(<AppShell sidebar={sidebar}>Page</AppShell>)
  const menu = screen.getByRole('button', { name: 'Menu' })
  await user.click(menu)
  await user.click(container.querySelector('.cc-shell__scrim') as HTMLElement)
  expect(menu).toHaveAttribute('aria-expanded', 'false')
  expect(menu).toHaveFocus()
  expect(document.body).not.toHaveFocus()
})

test('T03.10 AppShell: Escape with the menu closed does nothing (negative)', async () => {
  const user = userEvent.setup()
  const onMenuToggle = vi.fn()
  render(<AppShell sidebar={sidebar} onMenuToggle={onMenuToggle}>Page</AppShell>)
  await user.keyboard('{Escape}')
  expect(onMenuToggle).not.toHaveBeenCalled()
})

test('T03.10 AppShell theme pins the subtree, and there is no sidebar wrapper without a sidebar', () => {
  const { container } = render(<AppShell theme="dark">Page</AppShell>)
  expect(container.firstElementChild).toHaveAttribute('data-theme', 'dark')
  expect(document.getElementById('cc-shell-side')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull()
  expect(document.querySelector('[aria-controls]')).toBeNull()
})
