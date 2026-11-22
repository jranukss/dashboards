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

test('T16.09 a queued row is tagged Queued and Remove is named by the first words', async () => {
  const user = userEvent.setup()
  const onRemoveQueued = vi.fn()
  render(
    <Live
      working
      onRemoveQueued={onRemoveQueued}
      queued={[
        { id: 'a', text: 'Then update the changelog and the readme please' },
        { id: 'b', text: 'Thanks' },
      ]}
    />,
  )
  const group = screen.getByRole('group', { name: 'Queued messages' })
  expect(within(group).getByText('Queued')).toBeInTheDocument()
  await user.click(within(group).getByRole('button', { name: 'Remove queued message: Then update the changelog…' }))
  expect(onRemoveQueued).toHaveBeenCalledWith('a')
  expect(within(group).getByRole('button', { name: 'Remove queued message: Thanks' })).toBeInTheDocument()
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
