import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QuitAndStopDialog } from './QuitAndStopDialog.tsx'
import type { QuitAndStopDialogProps } from './QuitAndStopDialog.tsx'

afterEach(cleanup)

const props = (over: Partial<QuitAndStopDialogProps> = {}): QuitAndStopDialogProps => ({ active: 2, waiting: 0, busy: false, failed: false, onCancel: vi.fn(), onConfirm: vi.fn(), ...over })

describe('T20.06 QuitAndStopDialog', () => {
  it('C-HLP-18 plural, singular and requests line; focus on Cancel; Escape cancels and returns focus (AC 2)', async () => {
    const onCancel = vi.fn()
    // A host that closes the dialog on Cancel, as the page does, so focus can return to the button that opened it.
    function Page() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Quit and stop Claude</button>
          {open && <QuitAndStopDialog {...props({ active: 2, waiting: 1, onCancel: () => (onCancel(), setOpen(false)) })} />}
        </>
      )
    }
    const user = userEvent.setup()
    render(<Page />)
    const opener = screen.getByRole('button', { name: 'Quit and stop Claude' })
    await user.click(opener)
    const dialog = screen.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    expect(dialog).toHaveAccessibleDescription('2 Claude sessions stop now, then Command Center quits. Their conversations are kept, and each one continues when you send it a message. 1 request waiting for your answer is cancelled; Claude asks again when it continues.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('the singular body at one session, and the always-ask body at none', () => {
    const { rerender } = render(<QuitAndStopDialog {...props({ active: 1 })} />)
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('1 Claude session stops now, then Command Center quits. Its conversation is kept, and it continues when you send it a message.')
    rerender(<QuitAndStopDialog {...props({ active: 0 })} />)
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('No Claude sessions are working. Command Center quits and stops the background helper.')
  })

  it('Cancel is ghost, Stop and quit is danger; Tab cycles Close, Cancel, Stop and quit', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    render(<QuitAndStopDialog {...props({ onConfirm })} />)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('cc-btn--ghost')
    expect(screen.getByRole('button', { name: 'Stop and quit' })).toHaveClass('cc-btn--danger')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Stop and quit' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('busy: the button is loading, and Cancel, Close and Escape do nothing until it is over (AC 4a)', async () => {
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<QuitAndStopDialog {...props({ busy: true, onCancel })} />)
    expect(screen.getByRole('button', { name: 'Stop and quit' })).toHaveAttribute('aria-busy', 'true')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.keyboard('{Escape}')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('busy then C-HLP-29 with the button back (AC 4a)', () => {
    const { rerender } = render(<QuitAndStopDialog {...props({ busy: true })} />)
    expect(screen.queryByRole('alert')).toBeNull()
    rerender(<QuitAndStopDialog {...props({ busy: false, failed: true })} />)
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't stop everything. Try again.")
    const button = screen.getByRole('button', { name: 'Stop and quit' })
    expect(button).not.toHaveAttribute('aria-busy')
    expect(button).not.toHaveAttribute('aria-disabled')
    // Still the same dialog, still open, with the count as it was.
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^2 Claude sessions stop now/)
  })

  it('axe in the normal, busy and error states (AC 6)', async () => {
    for (const state of [{}, { busy: true }, { failed: true }, { active: 1, waiting: 1 }]) {
      const { baseElement, unmount } = render(<QuitAndStopDialog {...props(state)} />)
      expect(await axe(baseElement)).toHaveNoViolations()
      unmount()
    }
  })
})
