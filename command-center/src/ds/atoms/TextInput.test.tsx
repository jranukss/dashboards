import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { TextInput } from './TextInput'

test('T03.03 TextInput is a textbox named by its label and described by its hint', async () => {
  const { container } = render(
    <>
      <label htmlFor="t">Title</label>
      <TextInput id="t" placeholder="Fix the login redirect" aria-describedby="t-hint" />
      <span id="t-hint">Up to 200 characters.</span>
    </>,
  )
  const input = screen.getByRole('textbox', { name: 'Title' })
  expect(input).toHaveClass('cc-input', 'cc-focus')
  expect(input).toHaveAccessibleDescription('Up to 200 characters.')
  expect(input).not.toHaveAttribute('aria-invalid')
  expect(input).toHaveAttribute('placeholder', 'Fix the login redirect')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 Tab reaches the TextInput and typing changes its value', async () => {
  const onChange = vi.fn()
  render(<TextInput aria-label="Name" onChange={onChange} />)
  await userEvent.tab()
  const input = screen.getByRole('textbox', { name: 'Name' })
  expect(input).toHaveFocus()
  await userEvent.keyboard('Acme')
  expect(input).toHaveValue('Acme')
  expect(onChange).toHaveBeenCalledTimes(4)
})

test('T03.03 an invalid TextInput has aria-invalid and its error linked', async () => {
  const { container } = render(
    <>
      <label htmlFor="t">Title</label>
      <TextInput id="t" invalid aria-describedby="t-error" />
      <span id="t-error">Give the task a title.</span>
    </>,
  )
  const input = screen.getByRole('textbox', { name: 'Title' })
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAccessibleDescription('Give the task a title.')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 disabled and read-only TextInputs cannot be edited; read-only stays focusable (negative)', async () => {
  render(
    <>
      <TextInput aria-label="Folder" disabled defaultValue="C:/code/acme" />
      <TextInput aria-label="Name" readOnly defaultValue="Acme" />
    </>,
  )
  const disabled = screen.getByRole('textbox', { name: 'Folder' })
  const readOnly = screen.getByRole('textbox', { name: 'Name' })
  expect(disabled).toBeDisabled()
  expect(readOnly).toHaveAttribute('readonly')
  await userEvent.type(disabled, 'x')
  await userEvent.type(readOnly, 'x')
  expect(disabled).toHaveValue('C:/code/acme')
  expect(readOnly).toHaveValue('Acme')
  readOnly.blur()
  await userEvent.tab()
  expect(readOnly).toHaveFocus()
})

test('T03.03 a TextInput class name is added, not replaced', () => {
  render(<TextInput aria-label="Name" className="x" />)
  expect(screen.getByRole('textbox')).toHaveClass('cc-input', 'cc-focus', 'x')
})
