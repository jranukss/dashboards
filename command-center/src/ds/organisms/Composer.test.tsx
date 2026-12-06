import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Composer, type ComposerProps } from './Composer'

const models = [
  { value: 'sonnet', label: 'Sonnet', desc: 'Fast.' },
  { value: 'opus', label: 'Opus', desc: 'Deep.' },
]

function Live(props: ComposerProps) {
  const [value, setValue] = useState(props.value ?? '')
  return <Composer models={models} model="sonnet" onModeChange={() => {}} onModelChange={() => {}} {...props} value={value} onChange={(e) => setValue(e.target.value)} />
}

test('T16.09 Enter sends, Shift+Enter adds a line, an IME composition never sends', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  render(<Live onSend={onSend} />)
  const box = screen.getByRole('textbox', { name: 'Message to Claude' })
  await user.type(box, 'one{Shift>}{Enter}{/Shift}two')
  expect(box).toHaveValue('one\ntwo')
  expect(onSend).not.toHaveBeenCalled()
  fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
  fireEvent.keyDown(box, { key: 'Enter', keyCode: 229 })
  expect(onSend).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onSend).toHaveBeenCalledOnce()
  expect(box).toHaveFocus()
})

test('T16.09 clicking Send keeps focus in the box', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  render(<Live onSend={onSend} />)
  await user.type(screen.getByRole('textbox'), 'hello')
  await user.click(screen.getByRole('button', { name: 'Send' }))
  expect(onSend).toHaveBeenCalledOnce()
  expect(screen.getByRole('textbox')).toHaveFocus()
})

test('T16.09 an empty box disables Send and gives no reason text; Enter sends nothing', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  render(<Live onSend={onSend} />)
  const send = screen.getByRole('button', { name: 'Send' })
  expect(send).toBeDisabled()
  expect(send).not.toHaveAccessibleDescription()
  await user.type(screen.getByRole('textbox'), '   {Enter}')
  expect(onSend).not.toHaveBeenCalled()
  expect(send).toBeDisabled()
})

test('T16.09 working shows Stop and Queue message, and Enter queues', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  const onStop = vi.fn()
  render(<Live working onSend={onSend} onStop={onStop} value="next" />)
  expect(screen.getByRole('button', { name: 'Stop' }).tagName).toBe('BUTTON')
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
  expect(screen.getByRole('textbox')).toHaveAccessibleDescription('Enter queues your message · Stop interrupts Claude')
  await user.click(screen.getByRole('button', { name: 'Stop' }))
  expect(onStop).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'Queue message' }))
  expect(onSend).toHaveBeenCalledOnce()
})

test('T16.09 waiting shows the hint about the request above', () => {
  render(<Live waiting />)
  expect(screen.getByRole('textbox')).toHaveAccessibleDescription('Answer the request above first, or your message waits in the queue.')
})

test('T16.09 the mode menu has exactly Ask, Accept edits, Auto, Plan and nothing that skips permissions', async () => {
  const user = userEvent.setup()
  const onModeChange = vi.fn()
  render(<Live mode="acceptEdits" onModeChange={onModeChange} />)
  const pill = screen.getByRole('button', { name: 'Accept edits, permission mode' })
  expect(pill).toHaveAttribute('aria-haspopup', 'menu')
  await user.click(pill)
  const items = screen.getAllByRole('menuitemradio')
  expect(items.map((i) => i.querySelector('.cc-menu__label')?.textContent)).toEqual(['Ask', 'Accept edits', 'Auto', 'Plan'])
  expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
  expect(screen.queryByText(/bypass|skip|dangerous/i)).toBeNull()
  await user.click(screen.getByRole('menuitemradio', { name: /^Plan/ }))
  expect(onModeChange).toHaveBeenCalledWith('plan')
})

test('T16.09 the model pill is named by its value and its list is a radio menu', async () => {
  const user = userEvent.setup()
  const onModelChange = vi.fn()
  render(<Live onModelChange={onModelChange} />)
  await user.click(screen.getByRole('button', { name: 'Sonnet, model' }))
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(2)
  await user.click(screen.getByRole('menuitemradio', { name: /^Opus/ }))
  expect(onModelChange).toHaveBeenCalledWith('opus')
})

test('T16.09 a locked mode shows the Read-only tag instead of the mode pill', () => {
  render(<Live lockedMode={{ label: 'Read-only', description: "Claude can read files and search the web. It can't change anything." }} />)
  expect(screen.getByText('Read-only')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /permission mode/ })).toBeNull()
  expect(screen.getByRole('textbox')).toHaveAccessibleDescription(/can't change anything/)
})

test('T16.09 a disabled reason is shown, linked to the box, and nothing can be sent', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn()
  const { container } = render(
    <Live
      value="draft"
      onSend={onSend}
      disabledReason="Can't send: Acme's folder isn't on this machine any more."
      disabledAction={<button type="button">Change folder</button>}
    />,
  )
  const box = screen.getByRole('textbox', { name: 'Message to Claude' })
  expect(box).toBeDisabled()
  expect(box).toHaveAccessibleDescription("Can't send: Acme's folder isn't on this machine any more. Change folder")
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Ask, permission mode' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Change folder' }))
  expect(onSend).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.09 read-only disables the box with no reason text', () => {
  render(<Live readOnly />)
  expect(screen.getByRole('textbox')).toBeDisabled()
  expect(screen.getByRole('textbox')).not.toHaveAccessibleDescription()
})

test('T16.09 every state has no axe violations', async () => {
  const states: ComposerProps[] = [
    {},
    { value: 'typing' },
    { working: true, queued: [{ id: 'a', text: 'Then update the changelog' }] },
    { waiting: true },
    { readOnly: true },
    { lockedMode: { label: 'Read-only', description: 'Claude can read.' } },
  ]
  for (const props of states) {
    const { container, unmount } = render(<Live {...props} />)
    expect(await axe(container)).toHaveNoViolations()
    unmount()
  }
})

test('T16.02 without onModeChange the mode is a plain tag with its description as the title, and no menu offers a mode it does not apply (negative)', async () => {
  const { container } = render(<Composer mode="acceptEdits" value="" models={models} model="sonnet" />)
  expect(screen.queryByRole('button', { name: /permission mode/ })).toBeNull()
  expect(screen.queryByRole('button', { name: /, model/ })).toBeNull()
  const tag = screen.getByText('Accept edits').closest('.cc-tag')!
  expect(tag).toHaveAttribute('title', expect.stringContaining('edits files in this folder'))
  expect(tag).toHaveTextContent('Accept edits, permission mode')
  expect(screen.getByText('Enter sends · Shift+Enter for a new line')).toBeInTheDocument()
  expect((await axe(container)).violations).toEqual([])
})

test('T16.02 with the handlers the mode and model menus are there again', () => {
  render(<Composer mode="plan" value="" models={models} model="opus" onModeChange={() => {}} onModelChange={() => {}} />)
  expect(screen.getByRole('button', { name: 'Plan, permission mode' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Opus, model' })).toBeInTheDocument()
})

test('T16.02 a mode that is not known yet shows nothing, never a default (negative)', () => {
  render(<Composer value="" />)
  expect(screen.queryByText('Ask')).toBeNull()
  expect(screen.queryByRole('button', { name: /permission mode/ })).toBeNull()
})

const pausedTwo = [
  { id: 'a', text: 'Also rename the helper to parseRedirect' },
  { id: 'b', text: 'Then add a test for a relative path' },
]
const row = (name: string) => screen.getByRole('group', { name })
const rowButtons = (name: string) => within(row(name)).getAllByRole('button').map((b) => b.textContent)

test('T16.15 paused rows: group names, tag, three buttons', async () => {
  const user = userEvent.setup()
  const [onSendPaused, onRemovePaused, onEdit] = [vi.fn(), vi.fn(), vi.fn()]
  const long = `${'x'.repeat(60)}yz`
  render(<Live paused={[...pausedTwo, { id: 'c', text: long }]} onSendPaused={onSendPaused} onRemovePaused={onRemovePaused} onEdit={onEdit} />)
  expect(screen.getByRole('list', { name: 'Paused messages' })).toBeInTheDocument()
  const first = row('Paused: Also rename the helper to parseRedirect')
  expect(within(first).getByText('Paused')).toBeInTheDocument()
  expect(rowButtons('Paused: Also rename the helper to parseRedirect')).toEqual(['Send', 'Edit', 'Remove'])
  expect(row(`Paused: ${'x'.repeat(60)}…`)).toBeInTheDocument()
  await user.click(within(first).getByRole('button', { name: 'Send' }))
  await user.click(within(first).getByRole('button', { name: 'Edit' }))
  await user.click(within(first).getByRole('button', { name: 'Remove' }))
  expect(onSendPaused).toHaveBeenCalledWith('a')
  expect(onEdit).toHaveBeenCalledWith('a')
  expect(onRemovePaused).toHaveBeenCalledWith('a')
})

test('T16.15 the paused line, Resume and Remove all: names, order, singular and plural', async () => {
  const user = userEvent.setup()
  const [onResume, onRemoveAllPaused] = [vi.fn(), vi.fn()]
  const { rerender } = render(<Composer paused={pausedTwo} onResume={onResume} onRemoveAllPaused={onRemoveAllPaused} />)
  expect(screen.getByText("Claude hasn't read these 2 messages yet. They go in order after your next message, or press Resume.")).toBeInTheDocument()
  const resume = screen.getByRole('button', { name: 'Resume: send 2 paused messages in order' })
  const removeAll = screen.getByRole('button', { name: 'Remove all: remove 2 paused messages' })
  expect(resume.compareDocumentPosition(removeAll) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(resume)
  await user.click(removeAll)
  expect(onResume).toHaveBeenCalledOnce()
  expect(onRemoveAllPaused).toHaveBeenCalledOnce()
  rerender(<Composer paused={pausedTwo.slice(0, 1)} />)
  expect(screen.getByText("Claude hasn't read this message yet. It goes after your next message, or press Resume.")).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Resume: send the paused message' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Remove all: remove the paused message' })).toBeInTheDocument()
})

test('T16.15 queued rows have Edit and Remove, paused rows come first, and the list is named for what it holds', async () => {
  const user = userEvent.setup()
  const [onRemoveQueued, onEdit] = [vi.fn(), vi.fn()]
  const text = 'Then update the changelog and the readme please'
  const { rerender } = render(<Composer working queued={[{ id: 'q', text }]} onRemoveQueued={onRemoveQueued} onEdit={onEdit} />)
  expect(screen.getByRole('list', { name: 'Queued messages' })).toBeInTheDocument()
  expect(screen.queryByText(/Claude hasn't read/)).toBeNull()
  expect(rowButtons(`Queued: ${text}`)).toEqual(['Edit', 'Remove'])
  expect(within(row(`Queued: ${text}`)).getByText('Queued')).toBeInTheDocument()
  await user.click(within(row(`Queued: ${text}`)).getByRole('button', { name: 'Remove' }))
  await user.click(within(row(`Queued: ${text}`)).getByRole('button', { name: 'Edit' }))
  expect(onRemoveQueued).toHaveBeenCalledWith('q')
  expect(onEdit).toHaveBeenCalledWith('q')
  rerender(<Composer working paused={pausedTwo.slice(0, 1)} queued={[{ id: 'q', text }]} />)
  expect(screen.getByRole('list', { name: 'Queued and paused messages' })).toBeInTheDocument()
  expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual([`Paused: ${pausedTwo[0].text}`, `Queued: ${text}`])
})

test('T16.15 edit state: keys, IME, Escape does not bubble, blank Save disabled, box name by kind', async () => {
  const user = userEvent.setup()
  const [onEditSave, onEditCancel, onOuterKey] = [vi.fn(), vi.fn(), vi.fn()]
  const Editing = ({ text: start, ...props }: Partial<ComposerProps> & { text?: string }) => {
    const [text, setText] = useState(start ?? 'Also rename the helper')
    return (
      <div onKeyDown={onOuterKey}>
        <Composer
          paused={[{ id: 'a', text: 'Also rename the helper' }]}
          queued={[{ id: 'q', text: 'Thanks' }]}
          editing={{ id: 'a', text }}
          onEditChange={(e) => setText(e.target.value)}
          onEditSave={onEditSave}
          onEditCancel={onEditCancel}
          {...props}
        />
      </div>
    )
  }
  const { unmount } = render(<Editing />)
  const box = screen.getByRole('textbox', { name: 'Edit paused message' })
  expect(box).toHaveAccessibleDescription('Enter saves · Shift+Enter for a new line · Esc cancels')
  expect(screen.getByText('Editing message')).toBeInTheDocument()
  expect(within(row('Paused: Also rename the helper')).getByText('Paused')).toBeInTheDocument()
  await user.click(box)
  await user.keyboard('{Shift>}{Enter}{/Shift}more')
  expect(box).toHaveValue('Also rename the helper\nmore')
  expect(onEditSave).not.toHaveBeenCalled()
  fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
  fireEvent.keyDown(box, { key: 'Enter', keyCode: 229 })
  expect(onEditSave).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onEditSave).toHaveBeenCalledOnce()
  await user.keyboard('{Escape}')
  expect(onEditCancel).toHaveBeenCalledOnce()
  expect(onOuterKey.mock.calls.filter(([e]) => e.key === 'Escape')).toHaveLength(0)
  unmount()
  for (const text of ['', '   ']) {
    onEditSave.mockClear()
    const view = render(<Editing text={text} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAccessibleDescription()
    await user.type(screen.getByRole('textbox', { name: 'Edit paused message' }), '{Enter}')
    expect(onEditSave).not.toHaveBeenCalled()
    view.unmount()
  }
  render(<Composer queued={[{ id: 'q', text: 'Thanks' }]} editing={{ id: 'q', text: 'Thanks' }} />)
  expect(screen.getByRole('textbox', { name: 'Edit queued message' })).toBeInTheDocument()
  expect(within(row('Queued: Thanks')).getByText('Queued')).toBeInTheDocument()
})

test('T16.15 the same box stays mounted, with its focus, when its row moves from paused to queued', () => {
  const editing = { id: 'a', text: 'Also rename the helper' }
  const { rerender } = render(<Composer paused={[{ id: 'a', text: editing.text }]} editing={editing} />)
  const box = screen.getByRole('textbox', { name: 'Edit paused message' })
  box.focus()
  rerender(<Composer queued={[{ id: 'a', text: editing.text }]} editing={editing} />)
  const after = screen.getByRole('textbox', { name: 'Edit queued message' })
  expect(after).toBe(box)
  expect(after).toHaveFocus()
  expect(within(row(`Queued: ${editing.text}`)).getByText('Queued')).toBeInTheDocument()
})

test('T16.15 editing turns off Resume, Remove all and the other rows\' Edit with the reason; Send and Remove stay on', async () => {
  const user = userEvent.setup()
  const [onSendPaused, onRemovePaused] = [vi.fn(), vi.fn()]
  render(<Composer paused={pausedTwo} queued={[{ id: 'q', text: 'Thanks' }]} editing={{ id: 'a', text: pausedTwo[0].text }} onEdit={vi.fn()} onSendPaused={onSendPaused} onRemovePaused={onRemovePaused} />)
  const hold = screen.getByText('Save or cancel your edit first.')
  expect(hold).toBeVisible()
  for (const button of [
    screen.getByRole('button', { name: /^Resume/ }),
    screen.getByRole('button', { name: /^Remove all/ }),
    within(row(`Paused: ${pausedTwo[1].text}`)).getByRole('button', { name: 'Edit' }),
    within(row('Queued: Thanks')).getByRole('button', { name: 'Edit' }),
  ]) {
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription('Save or cancel your edit first.')
  }
  const other = within(row(`Paused: ${pausedTwo[1].text}`))
  expect(other.getByRole('button', { name: 'Send' })).toBeEnabled()
  expect(other.getByRole('button', { name: 'Remove' })).toBeEnabled()
  await user.click(other.getByRole('button', { name: 'Send' }))
  await user.click(other.getByRole('button', { name: 'Remove' }))
  expect(onSendPaused).toHaveBeenCalledWith('b')
  expect(onRemovePaused).toHaveBeenCalledWith('b')
})

test('T16.15 helper unreachable turns everything off; folder missing only Send and Resume; busy presses', async () => {
  const user = userEvent.setup()
  const [onEdit, onRemovePaused, onRemoveAllPaused] = [vi.fn(), vi.fn(), vi.fn()]
  const why = 'Can\'t send right now: Command Center is reconnecting to its background helper.'
  const handlers = { onEdit, onRemovePaused, onRemoveAllPaused }
  const { rerender } = render(<Composer paused={pausedTwo} disabledReason={why} pausedDisabled={{ all: true }} {...handlers} />)
  const all = [...within(screen.getByRole('list')).getAllByRole('button', { name: /^(Send|Edit|Remove)$/ }), screen.getByRole('button', { name: /^Resume/ }), screen.getByRole('button', { name: /^Remove all/ })]
  expect(all).toHaveLength(8)
  for (const button of all) {
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(why)
  }
  const gone = 'Can\'t send: Acme\'s folder isn\'t on this machine any more.'
  rerender(<Composer paused={pausedTwo} disabledReason={gone} pausedDisabled={{ send: true }} {...handlers} />)
  expect(screen.getAllByRole('button', { name: 'Send' }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
  expect(screen.getByRole('button', { name: /^Resume/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: /^Resume/ })).toHaveAccessibleDescription(gone)
  await user.click(screen.getAllByRole('button', { name: 'Edit' })[0])
  await user.click(screen.getAllByRole('button', { name: 'Remove' })[0])
  await user.click(screen.getByRole('button', { name: /^Remove all/ }))
  expect(onEdit).toHaveBeenCalledOnce()
  expect(onRemovePaused).toHaveBeenCalledOnce()
  expect(onRemoveAllPaused).toHaveBeenCalledOnce()
  rerender(<Composer paused={pausedTwo} pausedBusy="resume" />)
  expect(screen.getByRole('button', { name: /^Resume/ })).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('button', { name: /^Remove all/ })).toBeDisabled()
  rerender(<Composer paused={pausedTwo} pausedBusy="removeAll" />)
  expect(screen.getByRole('button', { name: /^Remove all/ })).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('button', { name: /^Resume/ })).toBeDisabled()
  rerender(<Composer paused={[{ ...pausedTwo[0], busy: true }, pausedTwo[1]]} onEdit={onEdit} />)
  const busy = within(row(`Paused: ${pausedTwo[0].text}`))
  for (const name of ['Send', 'Edit', 'Remove']) expect(busy.getByRole('button', { name })).toBeDisabled()
  expect(within(row(`Paused: ${pausedTwo[1].text}`)).getByRole('button', { name: 'Send' })).toBeEnabled()
  rerender(<Composer paused={pausedTwo} disabledReason={why} pausedDisabled={{ all: true }} editing={{ id: 'a', text: 'text' }} />)
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('T16.16 Edit shows only on a page that wires it (negative: no button that does nothing)', () => {
  const { rerender } = render(<Composer paused={pausedTwo} queued={[{ id: 'q', text: 'Thanks' }]} />)
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(3)
  rerender(<Composer paused={pausedTwo} queued={[{ id: 'q', text: 'Thanks' }]} onEdit={() => undefined} />)
  expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(3)
})

test('T16.15 read-only rows have no buttons, no paused line, and selectable text (negative)', () => {
  render(<Composer readOnly disabledReason="This project is archived." paused={pausedTwo} queued={[{ id: 'q', text: 'Thanks' }]} />)
  expect(within(screen.getByRole('list', { name: 'Queued and paused messages' })).queryAllByRole('button')).toHaveLength(0)
  expect(screen.queryByText(/Claude hasn't read/)).toBeNull()
  expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull()
  expect(screen.getByText(pausedTwo[0].text)).toBeVisible()
  expect(getComputedStyle(screen.getByText(pausedTwo[0].text)).userSelect).not.toBe('none')
})

test('T16.15 the too-late note shows in a quiet box and nothing in the composer is a live region (negative)', () => {
  const { container } = render(<Composer paused={pausedTwo} note="Claude already has this message." />)
  expect(screen.getByText('Claude already has this message.')).toBeVisible()
  expect(container.querySelector('[aria-live]')).toBeNull()
  expect(container.querySelector('[role="status"], [role="alert"], [role="log"]')).toBeNull()
})

test('T16.15 a failed send is written under the row and describes Send', () => {
  render(<Composer paused={[{ ...pausedTwo[0], sendError: 'the helper is not reachable' }, pausedTwo[1]]} />)
  const line = screen.getByText("Couldn't send: the helper is not reachable. Press Send to try again.")
  expect(within(row(`Paused: ${pausedTwo[0].text}`)).getByRole('button', { name: 'Send' })).toHaveAccessibleDescription(line.textContent!)
  expect(within(row(`Paused: ${pausedTwo[1].text}`)).getByRole('button', { name: 'Send' })).not.toHaveAccessibleDescription()
})

test('T16.15 every paused and queued state has no axe violations and every row button carries the 44 px class', async () => {
  const text = pausedTwo[0].text
  const states: ComposerProps[] = [
    { paused: pausedTwo.slice(0, 1) },
    { paused: pausedTwo, queued: [{ id: 'q', text: 'Thanks' }], working: true },
    { paused: [{ ...pausedTwo[0], sendError: 'the helper is not reachable' }] },
    { paused: pausedTwo, editing: { id: 'a', text } },
    { paused: pausedTwo, editing: { id: 'a', text: '' } },
    { queued: [{ id: 'q', text: 'Thanks' }], editing: { id: 'q', text: 'Thanks' } },
    { paused: pausedTwo, note: 'Claude already has this message.' },
    { paused: pausedTwo, disabledReason: 'Reconnecting.', pausedDisabled: { all: true } },
    { paused: pausedTwo, disabledReason: 'Folder missing.', pausedDisabled: { send: true } },
    { paused: pausedTwo, pausedBusy: 'resume' },
    { paused: pausedTwo, readOnly: true, disabledReason: 'Archived.' },
  ]
  for (const props of states) {
    const { container, unmount } = render(<Live {...props} />)
    expect(await axe(container)).toHaveNoViolations()
    for (const button of within(container.querySelector<HTMLElement>('.cc-composer__queue')!).queryAllByRole('button')) expect(button).toHaveClass('cc-composer__act')
    unmount()
  }
}, 30000)
