import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Segmented } from './Segmented'

const priority = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

test('T03.04 Segmented is a radiogroup named by label with one checked radio and one Tab stop', async () => {
  const { container } = render(<Segmented options={priority} defaultValue="medium" label="Priority" />)
  const group = screen.getByRole('radiogroup', { name: 'Priority' })
  const radios = screen.getAllByRole('radio')
  expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false'])
  expect(radios.map((r) => r.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1'])
  expect(screen.getByRole('radio', { name: 'Medium' }).querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(radios[0].querySelector('svg')).toBeNull()
  expect(group).not.toHaveAttribute('aria-disabled')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 Tab enters Segmented on the selected option and leaves in one stop; arrows move, select and wrap', async () => {
  const onChange = vi.fn()
  render(
    <>
      <button>before</button>
      <Segmented options={priority} defaultValue="none" label="Priority" onChange={onChange} />
      <button>after</button>
    </>,
  )
  await userEvent.tab()
  await userEvent.tab()
  expect(screen.getByRole('radio', { name: 'None' })).toHaveFocus()
  await userEvent.keyboard('{ArrowRight}{ArrowRight}')
  expect(screen.getByRole('radio', { name: 'Medium' })).toHaveFocus()
  expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked()
  expect(onChange).toHaveBeenLastCalledWith('medium')
  await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}')
  expect(screen.getByRole('radio', { name: 'High' })).toHaveFocus()
  expect(onChange).toHaveBeenLastCalledWith('high')
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  await userEvent.tab({ shift: true })
  expect(screen.getByRole('radio', { name: 'High' })).toHaveFocus()
})

test('T03.04 a controlled Segmented shows the value it is given', async () => {
  function Host() {
    const [v, setV] = useState('low')
    return <Segmented options={priority} value={v} onChange={setV} label="Priority" />
  }
  render(<Host />)
  await userEvent.click(screen.getByRole('radio', { name: 'High' }))
  expect(screen.getByRole('radio', { name: 'High' })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Low' })).not.toBeChecked()
})

test('T03.04 the Tab stop falls back to the first option when the selected one is removed (exploration)', () => {
  const { rerender } = render(<Segmented options={priority} value="high" label="Priority" />)
  expect(screen.getByRole('radio', { name: 'High' })).toHaveAttribute('tabindex', '0')
  rerender(<Segmented options={priority.slice(0, 3)} value="high" label="Priority" />)
  const radios = screen.getAllByRole('radio')
  expect(radios.map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
  expect(radios.some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false)
})

test('T03.04 a disabled Segmented cannot be changed (negative)', async () => {
  const onChange = vi.fn()
  const { container } = render(<Segmented options={priority} defaultValue="low" label="Priority" disabled onChange={onChange} />)
  expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-disabled', 'true')
  for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  await userEvent.click(screen.getByRole('radio', { name: 'High' }))
  expect(onChange).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.13 a disabled Segmented keeps the selected option with its check (AC 6)', () => {
  render(<Segmented options={priority} defaultValue="low" label="Priority" disabled />)
  const on = screen.getByRole('radio', { name: 'Low' })
  expect(on).toHaveAttribute('aria-checked', 'true')
  expect(on.querySelector('svg.cc-seg__check')).not.toBeNull()
  expect(screen.getByRole('radio', { name: 'High' }).querySelector('svg')).toBeNull()
  expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-disabled', 'true')
})

test('T16.02 a disabled option keeps its title, stays in the group and is skipped by the arrows (negative: never selected)', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(
    <Segmented
      label="View"
      value="chat"
      onChange={onChange}
      options={[
        { value: 'chat', label: 'Chat' },
        { value: 'terminal', label: 'Terminal', disabled: true, title: 'Comes with the terminal view' },
      ]}
    />,
  )
  const terminal = screen.getByRole('radio', { name: 'Terminal' })
  expect(terminal).toBeDisabled()
  expect(terminal).toHaveAttribute('title', 'Comes with the terminal view')
  const chat = screen.getByRole('radio', { name: 'Chat' })
  expect(chat).toBeEnabled()
  await user.tab()
  expect(chat).toHaveFocus()
  await user.keyboard('{ArrowRight}{ArrowDown}{ArrowLeft}')
  expect(chat).toHaveFocus()
  expect(onChange).not.toHaveBeenCalled()
  await user.click(terminal)
  expect(onChange).not.toHaveBeenCalled()
})
