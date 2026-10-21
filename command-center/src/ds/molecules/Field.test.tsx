import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Select } from '../atoms/Select'
import { TextInput } from '../atoms/TextInput'
import { Field } from './Field'

test('T03.04 Field labels the control and links the hint through aria-describedby', async () => {
  const { container } = render(
    <Field label="Title" htmlFor="t" hint="Up to 200 characters.">
      <TextInput id="t" />
    </Field>,
  )
  const input = screen.getByRole('textbox', { name: 'Title' })
  expect(input).toHaveAccessibleDescription('Up to 200 characters.')
  expect(input).toHaveAttribute('aria-describedby', 't-hint')
  expect(input).not.toHaveAttribute('aria-invalid')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 Field with an error marks the control invalid and announces the error', async () => {
  const { container, rerender } = render(
    <Field label="Project name" htmlFor="n" hint="Shown in the sidebar." error="Give the project a name.">
      <TextInput id="n" />
    </Field>,
  )
  const input = screen.getByRole('textbox', { name: 'Project name' })
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAttribute('aria-describedby', 'n-hint n-error')
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent('Give the project a name.')
  expect(alert).toHaveAttribute('id', 'n-error')
  expect(alert.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(container.firstChild).toHaveClass('cc-field--invalid')
  expect(await axe(container)).toHaveNoViolations()

  rerender(
    <Field label="Project name" htmlFor="n" hint="Shown in the sidebar.">
      <TextInput id="n" />
    </Field>,
  )
  const again = screen.getByRole('textbox', { name: 'Project name' })
  expect(again).not.toHaveAttribute('aria-invalid')
  expect(again).toHaveAttribute('aria-describedby', 'n-hint')
})

test('T03.04 Field keeps the describedby a control already has, and works with a Select', () => {
  render(
    <Field label="Client" htmlFor="c" error="Pick a client.">
      <Select id="c" aria-describedby="extra" options={['Choose', 'Acme']} />
    </Field>,
  )
  const select = screen.getByRole('combobox', { name: 'Client' })
  expect(select).toHaveAttribute('aria-describedby', 'extra c-error')
  expect(select).toHaveAttribute('aria-invalid', 'true')
})

test('T03.04 a plain Field with no hint or error leaves the control untouched (negative)', () => {
  render(
    <Field label="Details" htmlFor="d">
      <TextInput id="d" />
    </Field>,
  )
  expect(screen.getByRole('textbox', { name: 'Details' })).not.toHaveAttribute('aria-describedby')
  expect(document.querySelector('.cc-field__hint')).toBeNull()
})

test('T03.04 a disabled control inside a Field stays disabled and named', () => {
  render(
    <Field label="Folder" htmlFor="f">
      <TextInput id="f" disabled />
    </Field>,
  )
  expect(screen.getByRole('textbox', { name: 'Folder' })).toBeDisabled()
})
