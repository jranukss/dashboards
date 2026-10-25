import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { DateInput } from './DateInput'

const dateInput = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[type="date"]')!

test('T03.03 DateInput is a native date input labelled by its field, with Clear named "Clear due date"', async () => {
  const onClear = vi.fn()
  const { container } = render(
    <>
      <label htmlFor="due">Due</label>
      <DateInput id="due" value="2026-10-23" onChange={() => {}} onClear={onClear} className="x" />
    </>,
  )
  const input = dateInput(container)
  expect(input).toHaveAttribute('id', 'due')
  expect(input).toHaveClass('cc-input', 'cc-date__input', 'cc-focus')
  expect(input).toHaveValue('2026-10-23')
  expect(input).toHaveAccessibleName('Due')
  expect(input).not.toHaveAttribute('aria-invalid')
  expect(input.parentElement).toHaveClass('cc-date', 'x')
  const clear = screen.getByRole('button', { name: 'Clear due date' })
  expect(clear).toHaveTextContent('Clear')
  expect(clear).toBeEnabled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 with a value, pressing Clear fires onClear (AC 5)', async () => {
  const onClear = vi.fn()
  render(<DateInput aria-label="Due" value="2026-10-23" onChange={() => {}} onClear={onClear} />)
  await userEvent.click(screen.getByRole('button', { name: 'Clear Due' }))
  expect(onClear).toHaveBeenCalledTimes(1)
})

test('T03.03 with no value, Clear is disabled and does nothing (AC 5, negative)', async () => {
  const onClear = vi.fn()
  const { rerender } = render(<DateInput value="" onChange={() => {}} onClear={onClear} />)
  const clear = screen.getByRole('button', { name: 'Clear due date' })
  expect(clear).toBeDisabled()
  await userEvent.click(clear)
  expect(onClear).not.toHaveBeenCalled()
  rerender(<DateInput onClear={onClear} />)
  expect(screen.getByRole('button', { name: 'Clear due date' })).toBeDisabled()
})

test('T03.03 a controlled DateInput empties on Clear and then disables Clear', async () => {
  function Controlled() {
    const [due, setDue] = useState('2026-10-23')
    return <DateInput aria-label="Due" value={due} onChange={(e) => setDue(e.target.value)} onClear={() => setDue('')} />
  }
  const { container } = render(<Controlled />)
  const clear = screen.getByRole('button', { name: 'Clear Due' })
  await userEvent.click(clear)
  expect(dateInput(container)).toHaveValue('')
  expect(clear).toBeDisabled()
})

test('T03.03 after Clear, focus moves to the date field instead of dropping to the page (QAT03.03-01)', async () => {
  function Controlled() {
    const [due, setDue] = useState('2026-10-23')
    return <DateInput aria-label="Due" value={due} onChange={(e) => setDue(e.target.value)} onClear={() => setDue('')} />
  }
  const { container } = render(<Controlled />)
  const clear = screen.getByRole('button', { name: 'Clear Due' })
  clear.focus()
  await userEvent.keyboard('{Enter}')
  expect(dateInput(container)).toHaveValue('')
  expect(clear).toBeDisabled()
  expect(dateInput(container)).toHaveFocus()
})

test('T03.03 a defaultValue counts as a value; no onClear and no value shows no Clear', () => {
  const { container, rerender } = render(<DateInput defaultValue="2026-11-02" />)
  expect(dateInput(container)).toHaveValue('2026-11-02')
  expect(screen.getByRole('button', { name: 'Clear due date' })).toBeEnabled()
  rerender(<DateInput key="empty" />)
  expect(screen.queryByRole('button')).toBeNull()
})

test('T03.03 a disabled DateInput disables Clear too; invalid sets aria-invalid (negative)', () => {
  const { container, rerender } = render(<DateInput value="2026-10-23" onChange={() => {}} onClear={() => {}} disabled />)
  expect(dateInput(container)).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Clear due date' })).toBeDisabled()
  rerender(<DateInput value="2026-10-23" onChange={() => {}} onClear={() => {}} invalid />)
  expect(dateInput(container)).toHaveAttribute('aria-invalid', 'true')
})

test('T03.03 clearLabel changes the Clear text and name', () => {
  render(<DateInput value="2026-10-23" onChange={() => {}} onClear={() => {}} clearLabel="Remove" />)
  expect(screen.getByRole('button', { name: 'Remove due date' })).toHaveTextContent('Remove')
})

test('T03.13 Clear by mouse or by Enter leaves focus on the date field (AC 5)', async () => {
  function Controlled() {
    const [due, setDue] = useState('2026-10-23')
    return <DateInput aria-label="Due" value={due} onChange={(e) => setDue(e.target.value)} onClear={() => setDue('')} />
  }
  for (const how of ['click', 'enter'] as const) {
    const { container, unmount } = render(<Controlled />)
    const clear = screen.getByRole('button', { name: 'Clear Due' })
    if (how === 'click') await userEvent.click(clear)
    else {
      clear.focus()
      await userEvent.keyboard('{Enter}')
    }
    expect(dateInput(container)).toHaveValue('')
    expect(clear).toBeDisabled()
    expect(dateInput(container)).toHaveFocus()
    unmount()
  }
})
