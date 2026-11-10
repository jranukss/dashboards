import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Button } from '../atoms/Button'
import { TextInput } from '../atoms/TextInput'
import { Combobox } from '../molecules/Combobox'
import { Field } from '../molecules/Field'
import { Menu } from '../molecules/Menu'
import { Dialog } from './Dialog'

const footer = (
  <>
    <Button variant="ghost">Cancel</Button>
    <Button variant="primary">Add task</Button>
  </>
)

test('T03.10 Dialog is a modal dialog labelled by its title and described by its description', async () => {
  const { container } = render(
    <Dialog title="Add task" description="It goes to Pending." footer={footer}>
      <Field label="Title" htmlFor="t"><TextInput id="t" /></Field>
    </Dialog>,
  )
  const dialog = screen.getByRole('dialog', { name: 'Add task', description: 'It goes to Pending.' })
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(screen.getByRole('heading', { level: 2, name: 'Add task' })).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.10 Dialog sizes are 480, 560 and 760 px, width overrides, and the default is 520', () => {
  const { rerender } = render(<Dialog title="a" size="confirm" />)
  const max = () => screen.getByRole('dialog').style.maxWidth
  expect(max()).toBe('480px')
  rerender(<Dialog title="a" size="form" />)
  expect(max()).toBe('560px')
  rerender(<Dialog title="a" size="command" />)
  expect(max()).toBe('760px')
  rerender(<Dialog title="a" size="form" width={400} />)
  expect(max()).toBe('400px')
  rerender(<Dialog title="a" />)
  expect(max()).toBe('520px')
})

test('T03.10 Dialog role alertdialog; open false renders nothing; inline has no aria-modal', () => {
  const { rerender } = render(<Dialog title="Delete Playground?" role="alertdialog" />)
  expect(screen.getByRole('alertdialog', { name: 'Delete Playground?' })).toBeInTheDocument()
  rerender(<Dialog title="Delete Playground?" open={false} />)
  expect(screen.queryByRole('alertdialog')).toBeNull()
  rerender(<Dialog title="Docs" inline />)
  expect(screen.getByRole('dialog', { name: 'Docs' })).not.toHaveAttribute('aria-modal')
})

test('T03.10 Dialog bare has no header or Close and the title is its accessible name', () => {
  render(<Dialog title="Command bar" bare size="command"><TextInput aria-label="Command" /></Dialog>)
  expect(screen.getByRole('dialog', { name: 'Command bar' })).toBeInTheDocument()
  expect(screen.queryByRole('heading')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
})

test('T03.10 Dialog shows a refused save as an alert at the top and keeps the fields', () => {
  render(<Dialog title="Add task" error="The server refused this task."><TextInput aria-label="Title" defaultValue="Keep me" /></Dialog>)
  expect(screen.getByRole('alert')).toHaveTextContent('The server refused this task.')
  expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Keep me')
})

test('T03.10 Dialog focus starts on the first field of a form', () => {
  render(
    <Dialog title="Add task" footer={footer}>
      <TextInput aria-label="Title" />
      <TextInput aria-label="Details" />
    </Dialog>,
  )
  expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus()
})

test('T03.10 Dialog focus starts on Cancel in a destructive confirmation, and on the primary in other confirmations', () => {
  const { unmount } = render(<Dialog title="Delete Playground?" role="alertdialog" footer={<><Button variant="ghost">Cancel</Button><Button variant="danger">Delete project</Button></>} />)
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  unmount()
  render(<Dialog title="Archive Playground?" footer={footer} />)
  expect(screen.getByRole('button', { name: 'Add task' })).toHaveFocus()
})

test('T03.10 Dialog leaves focus on a child that already took it (autoFocus)', () => {
  render(
    <Dialog title="Add task">
      <TextInput aria-label="Title" />
      <TextInput aria-label="Details" autoFocus />
    </Dialog>,
  )
  expect(screen.getByRole('textbox', { name: 'Details' })).toHaveFocus()
})

test('T03.10 Dialog traps Tab and Shift+Tab inside, ten Tabs never reach the page behind', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Button>Behind</Button>
      <Dialog title="Add task" footer={footer}>
        <TextInput aria-label="Title" />
      </Dialog>
    </>,
  )
  const dialog = screen.getByRole('dialog')
  for (let i = 0; i < 10; i++) {
    await user.tab()
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
  }
  await user.tab({ shift: true })
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  expect(screen.getByRole('button', { name: 'Behind' })).not.toHaveFocus()
})

function Opener({ onClosed }: { onClosed?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Add task</Button>
      <Dialog title="New task" open={open} onClose={() => { setOpen(false); onClosed?.() }} footer={<Button variant="ghost">Cancel</Button>}>
        <TextInput aria-label="Title" />
      </Dialog>
    </>
  )
}

test('T03.10 Dialog: Escape closes and focus returns to the opener', async () => {
  const user = userEvent.setup()
  render(<Opener />)
  const opener = screen.getByRole('button', { name: 'Add task' })
  await user.click(opener)
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
})

test('T03.10 Dialog: Close closes and focus returns to the opener', async () => {
  const user = userEvent.setup()
  render(<Opener />)
  const opener = screen.getByRole('button', { name: 'Add task' })
  await user.click(opener)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
})

test('T13.08 Dialog: closeReason makes Close focusable, described and inert (AC 5)', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Dialog title="Archive" closeReason="Waiting for the background runs to stop." onClose={onClose}><p>Body text</p></Dialog>)
  const close = screen.getByRole('button', { name: 'Close' })
  close.focus()
  expect(close).toHaveFocus()
  expect(close).toHaveAttribute('aria-disabled', 'true')
  expect(close).toHaveAccessibleDescription('Waiting for the background runs to stop.')
  await user.click(close)
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onClose).not.toHaveBeenCalled()
})

test('T03.10 Dialog: a scrim click closes when nothing was typed', async () => {
  const user = userEvent.setup()
  render(<Opener />)
  await user.click(screen.getByRole('button', { name: 'Add task' }))
  await user.click(screen.getByRole('dialog').parentElement as HTMLElement)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('T03.10 Dialog: after typing, a scrim click does not close it (negative)', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Dialog title="New task" onClose={onClose}><TextInput aria-label="Title" /></Dialog>)
  await user.type(screen.getByRole('textbox', { name: 'Title' }), 'a')
  await user.click(screen.getByRole('dialog').parentElement as HTMLElement)
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

test('T03.10 Dialog: a click inside the panel does not close it, and a press that starts inside and ends on the scrim does not either', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Dialog title="New task" onClose={onClose}><p>Body text</p></Dialog>)
  await user.click(screen.getByText('Body text'))
  expect(onClose).not.toHaveBeenCalled()
  const scrim = screen.getByRole('dialog').parentElement as HTMLElement
  await user.pointer([{ keys: '[MouseLeft>]', target: screen.getByText('Body text') }, { target: scrim }, { keys: '[/MouseLeft]' }])
  expect(onClose).not.toHaveBeenCalled()
})

test('T03.10 Dialog: Escape closes an open Combobox list first, then the Dialog on the next Escape', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(
    <Dialog title="New task" onClose={onClose}>
      <Field label="Project" htmlFor="proj"><Combobox id="proj" options={['Acme portal', 'Globex billing']} /></Field>
    </Dialog>,
  )
  const combo = screen.getByRole('combobox', { name: 'Project' })
  await user.click(combo)
  await user.keyboard('{ArrowDown}')
  expect(combo).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard('{Escape}')
  expect(combo).toHaveAttribute('aria-expanded', 'false')
  expect(onClose).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('T03.10 Dialog: Escape closes an open Menu first, and the Menu list is drawn inside the modal so assistive tech can reach it', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(
    <Dialog title="More options" onClose={onClose}>
      <Menu label="Mode" items={[{ label: 'Background' }, { label: 'Desktop' }]}>Mode</Menu>
    </Dialog>,
  )
  await user.click(screen.getByRole('button', { name: 'Mode' }))
  const list = screen.getByRole('menu')
  expect(screen.getByRole('dialog')).toContainElement(list)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(onClose).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('T03.10 Dialog: Tab wraps past a hidden last control instead of leaving the panel', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Button>Behind</Button>
      <Dialog title="Add task" footer={<><Button>Cancel</Button><Button hidden>Hidden</Button></>}>
        <TextInput aria-label="Title" />
      </Dialog>
    </>,
  )
  screen.getByRole('button', { name: 'Cancel' }).focus()
  await user.tab()
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  await user.tab({ shift: true })
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
})

test('T03.10 Dialog: when the opener left the page while open, focus goes to main instead of the body', async () => {
  const user = userEvent.setup()
  function Page() {
    const [step, setStep] = useState<'closed' | 'open' | 'removed'>('closed')
    return (
      <main id="cc-main" tabIndex={-1}>
        {step === 'removed' ? null : <Button onClick={() => setStep('open')}>Add task</Button>}
        <Button onClick={() => setStep('removed')}>Remove opener</Button>
        <Dialog title="New task" open={step !== 'closed'} onClose={() => setStep('closed')}><TextInput aria-label="Title" /></Dialog>
      </main>
    )
  }
  render(<Page />)
  await user.click(screen.getByRole('button', { name: 'Add task' }))
  const remove = screen.getByRole('button', { name: 'Remove opener' })
  // The opener is removed by something other than the dialog (a live update); then Escape.
  fireEvent.click(remove)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.getElementById('cc-main')).toHaveFocus()
})
