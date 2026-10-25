import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Select } from './Select'

test('T03.03 Select is a native combobox named by its label, with string and {value, label} options', async () => {
  const { container } = render(
    <>
      <label htmlFor="m">Move to</label>
      <Select id="m" options={['Pending', { value: 'progress', label: 'In progress' }]} defaultValue="progress" />
    </>,
  )
  const select = screen.getByRole('combobox', { name: 'Move to' })
  expect(select.tagName).toBe('SELECT')
  expect(select).toHaveClass('cc-select', 'cc-focus')
  expect(select).not.toHaveAttribute('aria-invalid')
  expect(select).toHaveValue('progress')
  expect(screen.getAllByRole('option').map((o) => [o.getAttribute('value'), o.textContent])).toEqual([
    ['Pending', 'Pending'],
    ['progress', 'In progress'],
  ])
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 choosing a Select option changes the value and fires onChange', async () => {
  const onChange = vi.fn()
  render(<Select aria-label="Terminal" options={['Windows Terminal', 'PowerShell']} onChange={onChange} />)
  const select = screen.getByRole('combobox', { name: 'Terminal' })
  await userEvent.selectOptions(select, 'PowerShell')
  expect(select).toHaveValue('PowerShell')
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('T03.03 an invalid Select has aria-invalid; a disabled one cannot change (negative)', async () => {
  const onChange = vi.fn()
  render(
    <>
      <Select aria-label="Client" options={['Acme']} invalid />
      <Select aria-label="Project" options={['Acme', 'Globex']} disabled onChange={onChange} />
    </>,
  )
  expect(screen.getByRole('combobox', { name: 'Client' })).toHaveAttribute('aria-invalid', 'true')
  const off = screen.getByRole('combobox', { name: 'Project' })
  expect(off).toBeDisabled()
  await userEvent.selectOptions(off, 'Globex')
  expect(off).toHaveValue('Acme')
  expect(onChange).not.toHaveBeenCalled()
})

test('T03.13 a read-only Select is focusable and named, has no change path by mouse or keys (AC 4, negative)', async () => {
  const onChange = vi.fn()
  const { container } = render(
    <>
      <label htmlFor="p">Project</label>
      <Select id="p" options={['Acme', 'Globex']} defaultValue="Acme" readOnly onChange={onChange} />
      <button>after</button>
    </>,
  )
  const select = screen.getByRole('combobox', { name: 'Project' })
  expect(select).toHaveAttribute('aria-readonly', 'true')
  expect(select).toHaveClass('cc-select--readonly')
  expect(select).toBeEnabled()
  await userEvent.tab()
  expect(select).toHaveFocus()
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.keyboard('G')
  await userEvent.keyboard('{End}')
  expect(select).toHaveValue('Acme')
  await userEvent.click(select)
  await userEvent.selectOptions(select, 'Globex')
  expect(select).toHaveValue('Acme')
  expect(onChange).not.toHaveBeenCalled()
  expect(select).toHaveFocus()
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.13 a controlled read-only Select keeps its value and a Select without readOnly has no aria-readonly', async () => {
  render(
    <>
      <Select aria-label="Archived" options={['Acme', 'Globex']} value="Globex" readOnly />
      <Select aria-label="Live" options={['Acme', 'Globex']} />
    </>,
  )
  expect(screen.getByRole('combobox', { name: 'Archived' })).toHaveValue('Globex')
  expect(screen.getByRole('combobox', { name: 'Live' })).not.toHaveAttribute('aria-readonly')
  expect(screen.getByRole('combobox', { name: 'Live' })).not.toHaveClass('cc-select--readonly')
})
