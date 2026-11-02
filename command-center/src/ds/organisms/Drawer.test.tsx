import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Button } from '../atoms/Button'
import { IconButton } from '../atoms/IconButton'
import { TextArea } from '../atoms/TextArea'
import { Segmented } from '../molecules/Segmented'
import { Drawer } from './Drawer'

test('T03.10 Drawer is a modal dialog labelled by its title heading, which is the focus target (tabindex -1)', async () => {
  const { container } = render(<Drawer title="Fix the login copy" eyebrow="In progress" titleAction={<IconButton icon="pen" label="Edit title" variant="ghost" />}>Body</Drawer>)
  const drawer = screen.getByRole('dialog', { name: 'Fix the login copy' })
  expect(drawer).toHaveAttribute('aria-modal', 'true')
  const title = screen.getByRole('heading', { level: 2, name: 'Fix the login copy' })
  expect(title).toHaveAttribute('tabindex', '-1')
  expect(title).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Edit title' })).toBeInTheDocument()
  expect(screen.getByText('In progress')).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.10 Drawer loading shows a busy skeleton instead of the body', () => {
  const { container } = render(<Drawer title="Task" loading>Real body</Drawer>)
  expect(screen.queryByText('Real body')).toBeNull()
  expect(container.querySelector('.cc-drawer__body')).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelector('.cc-skel')).not.toBeNull()
})

test('T03.10 Drawer keeps the footer outside the scrolling body; open false renders nothing; inline has no aria-modal', () => {
  const { container, rerender } = render(<Drawer title="Task" footer={<Button>Save</Button>}>Body</Drawer>)
  expect(container.querySelector('.cc-drawer__body')).not.toContainElement(screen.getByRole('button', { name: 'Save' }))
  rerender(<Drawer title="Task" open={false} />)
  expect(screen.queryByRole('dialog')).toBeNull()
  rerender(<Drawer title="Task" inline />)
  expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal')
})

test('T03.10 Drawer Close is a named button (44px control)', async () => {
  const onClose = vi.fn()
  render(<Drawer title="Task" onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('T03.10 Drawer leaves focus on a child that already took it (Respond goes to the reply box)', () => {
  render(<Drawer title="Task"><TextArea aria-label="Reply" autoFocus /></Drawer>)
  expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveFocus()
})

test('T03.10 Drawer traps Tab inside', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Button>Behind</Button>
      <Drawer title="Task" footer={<Button>Save</Button>}><TextArea aria-label="Reply" /></Drawer>
    </>,
  )
  const drawer = screen.getByRole('dialog')
  for (let i = 0; i < 10; i++) {
    await user.tab()
    expect(drawer).toContainElement(document.activeElement as HTMLElement)
  }
})

test('T06.04 Drawer traps Tab when the last control is a radio group with a roving tabindex (negative: Tab never leaves)', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Button>Behind</Button>
      <Drawer title="Task"><Segmented label="Priority" options={[{ value: 'a', label: 'None' }, { value: 'b', label: 'High' }]} defaultValue="a" /></Drawer>
    </>,
  )
  const drawer = screen.getByRole('dialog')
  for (let i = 0; i < 8; i++) {
    await user.tab()
    expect(drawer).toContainElement(document.activeElement as HTMLElement)
  }
})

function Opener() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open task</Button>
      <Drawer title="Task" open={open} onClose={() => setOpen(false)}>Body</Drawer>
    </>
  )
}

test('T03.10 Drawer: Escape closes and focus returns to the opener', async () => {
  const user = userEvent.setup()
  render(<Opener />)
  const opener = screen.getByRole('button', { name: 'Open task' })
  await user.click(opener)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
})

test('T03.10 Drawer: a scrim click closes it even after typing, because the page keeps the draft', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Drawer title="Task" onClose={onClose}><TextArea aria-label="Reply" /></Drawer>)
  await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'draft')
  await user.click(screen.getByRole('dialog').parentElement as HTMLElement)
  expect(onClose).toHaveBeenCalledTimes(1)
})
