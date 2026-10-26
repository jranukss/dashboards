import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Combobox } from './Combobox'
import { Field } from './Field'

const projects = [
  { value: 'p1', label: 'Acme portal', color: 'teal' },
  { value: 'p2', label: 'Globex billing', color: 'rose' },
  { value: 'p3', label: 'Initech', color: 'amber' },
]

function Labelled(props: Partial<React.ComponentProps<typeof Combobox>>) {
  return (
    <Field label="Project" htmlFor="proj">
      <Combobox id="proj" options={projects} {...props} />
    </Field>
  )
}

test('T03.04 Combobox closed is an ARIA 1.2 combobox named by its Field, with the placeholder', async () => {
  const { container } = render(<Labelled />)
  const box = screen.getByRole('combobox', { name: 'Project' })
  expect(box).toHaveAttribute('aria-expanded', 'false')
  expect(box).toHaveAttribute('aria-controls', 'proj-list')
  expect(box).toHaveAttribute('aria-autocomplete', 'list')
  expect(box).not.toHaveAttribute('aria-activedescendant')
  expect(box).toHaveAttribute('placeholder', 'Type to find a project')
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 ArrowDown opens the listbox on the first option; options carry their colour dot', async () => {
  const { container } = render(<Labelled />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  const box = screen.getByRole('combobox', { name: 'Project' })
  expect(box).toHaveAttribute('aria-expanded', 'true')
  const list = screen.getByRole('listbox', { name: 'Options' })
  expect(list).toHaveAttribute('id', 'proj-list')
  const options = screen.getAllByRole('option')
  expect(options.map((o) => o.textContent)).toEqual(['Acme portal', 'Globex billing', 'Initech'])
  expect(options.map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
  expect(box).toHaveAttribute('aria-activedescendant', options[0].id)
  expect(options[0].querySelector('.cc-dot')).not.toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 arrows move the active option, Enter picks it, closes and fills the text', async () => {
  const onChange = vi.fn()
  render(<Labelled onChange={onChange} />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}')
  const box = screen.getByRole('combobox')
  expect(box).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Globex billing' }).id)
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
  expect(box).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Globex billing' }).id)
  await userEvent.keyboard('{Enter}')
  expect(onChange).toHaveBeenCalledWith('p2')
  expect(box).toHaveValue('Globex billing')
  expect(box).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('T03.04 typing filters the options; clicking one picks it', async () => {
  const onChange = vi.fn()
  render(<Labelled onChange={onChange} />)
  await userEvent.type(screen.getByRole('combobox'), 'INI')
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Initech'])
  await userEvent.click(screen.getByRole('option', { name: 'Initech' }))
  expect(onChange).toHaveBeenCalledWith('p3')
  expect(screen.getByRole('combobox')).toHaveValue('Initech')
  expect(screen.getByRole('combobox')).toHaveFocus()
})

test('T03.04 AC 6: text that matches nothing shows "No project matches" and Escape closes it, keeping the text', async () => {
  const onChange = vi.fn()
  const { container } = render(<Labelled onChange={onChange} />)
  const box = screen.getByRole('combobox')
  await userEvent.type(box, 'zzz')
  expect(screen.getByText('No project matches')).toBeInTheDocument()
  expect(screen.queryAllByRole('option').filter((o) => o.getAttribute('aria-disabled') !== 'true')).toHaveLength(0)
  expect(box).not.toHaveAttribute('aria-activedescendant')
  expect(await axe(container)).toHaveNoViolations()
  await userEvent.keyboard('{Enter}')
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.getByText('No project matches')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByText('No project matches')).toBeNull()
  expect(box).toHaveAttribute('aria-expanded', 'false')
  expect(box).toHaveValue('zzz')
  expect(box).toHaveFocus()
})

test('T03.04 Escape only closes an open Combobox; a closed one lets the key through (negative)', async () => {
  const onKeyDown = vi.fn()
  render(
    <div onKeyDown={onKeyDown}>
      <Labelled />
    </div>,
  )
  await userEvent.tab()
  await userEvent.keyboard('{Escape}')
  expect(onKeyDown).toHaveBeenCalledTimes(1)
  await userEvent.keyboard('{ArrowDown}')
  onKeyDown.mockClear()
  await userEvent.keyboard('{Escape}')
  expect(onKeyDown).not.toHaveBeenCalled()
})

test('T03.04 emptyText replaces the default message', async () => {
  render(<Labelled emptyText="No client matches" />)
  await userEvent.type(screen.getByRole('combobox'), 'q')
  expect(screen.getByText('No client matches')).toBeInTheDocument()
})

test('T03.04 leaving the field closes the list and puts the chosen label back', async () => {
  render(
    <>
      <Labelled defaultValue="p1" />
      <button>after</button>
    </>,
  )
  const box = screen.getByRole('combobox')
  expect(box).toHaveValue('Acme portal')
  await userEvent.clear(box)
  await userEvent.type(box, 'gl')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(box).toHaveValue('Acme portal')
})

test('T03.04 a chosen option shows every option again when reopened, with the chosen one active', async () => {
  render(<Labelled defaultValue="p2" />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getAllByRole('option')).toHaveLength(3)
  expect(screen.getByRole('combobox')).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Globex billing' }).id)
})

test('T03.04 a controlled value changes the text; string options work', async () => {
  function Host() {
    const [v, setV] = useState('b')
    return (
      <>
        <Combobox id="c" options={['a', 'b', 'c']} value={v} onChange={setV} />
        <button onClick={() => setV('c')}>set c</button>
      </>
    )
  }
  render(<Host />)
  expect(screen.getByRole('combobox')).toHaveValue('b')
  await userEvent.click(screen.getByRole('button', { name: 'set c' }))
  expect(screen.getByRole('combobox')).toHaveValue('c')
})

test('T03.04 defaultOpen and openOnFocus open the list; disabled stays closed', async () => {
  const { rerender } = render(<Labelled defaultOpen />)
  expect(screen.getByRole('listbox')).toBeInTheDocument()
  rerender(<Labelled disabled />)
  expect(screen.getByRole('combobox')).toBeDisabled()
})

test('T03.04 openOnFocus opens the list on Tab', async () => {
  render(<Labelled openOnFocus />)
  await userEvent.tab()
  expect(screen.getByRole('listbox')).toBeInTheDocument()
})

test('T03.04 Combobox with 40 options keeps the active option scrolled into the list (exploration)', async () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ value: `p${i}`, label: `Project ${i + 1}` }))
  render(<Combobox id="many" options={many} />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getAllByRole('option')).toHaveLength(40)
  await userEvent.keyboard('{ArrowDown>39/}')
  const box = screen.getByRole('combobox')
  expect(box).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Project 40' }).id)
  await userEvent.type(box, '4')
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Project 4', 'Project 14', 'Project 24', 'Project 34', 'Project 40'])
})

test('T03.13 Combobox takes invalid, aria-invalid and aria-describedby on its input (AC 7)', () => {
  const { rerender } = render(<Labelled invalid aria-describedby="note" />)
  const box = screen.getByRole('combobox', { name: 'Project' })
  expect(box).toHaveAttribute('aria-invalid', 'true')
  expect(box).toHaveAttribute('aria-describedby', 'note')
  rerender(<Labelled aria-invalid="true" />)
  expect(screen.getByRole('combobox', { name: 'Project' })).toHaveAttribute('aria-invalid', 'true')
  rerender(<Labelled />)
  expect(screen.getByRole('combobox', { name: 'Project' })).not.toHaveAttribute('aria-invalid')
})

test('T03.13 a Field error puts aria-invalid and the error id on the Combobox input, once (AC 7)', async () => {
  const { container } = render(
    <Field label="Project" htmlFor="proj" error="Pick a project.">
      <Combobox id="proj" options={projects} />
    </Field>,
  )
  const box = screen.getByRole('combobox', { name: 'Project' })
  expect(box).toHaveAttribute('aria-invalid', 'true')
  expect(box).toHaveAttribute('aria-describedby', 'proj-error')
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.15 the listbox is not in the tab order', async () => {
  render(<Labelled defaultOpen />)
  expect(screen.getByRole('listbox')).toHaveAttribute('tabindex', '-1')
})

test('T03.15 clicking an option in a scrolled list chooses it', async () => {
  const onChange = vi.fn()
  const many = Array.from({ length: 40 }, (_, i) => ({ value: `p${i}`, label: `Project ${i + 1}` }))
  render(<Combobox id="many" options={many} onChange={onChange} />)
  await userEvent.tab()
  await userEvent.keyboard('{ArrowDown>30/}')
  await userEvent.click(screen.getByRole('option', { name: 'Project 31' }))
  expect(onChange).toHaveBeenCalledWith('p30')
  expect(screen.getByRole('combobox')).toHaveValue('Project 31')
  expect(screen.queryByRole('listbox')).toBeNull()
})
