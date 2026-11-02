import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { projectColors } from '../model'
import { SwatchGroup } from './SwatchGroup'

test('T03.04 SwatchGroup is a radio group named "Color" with six swatches named by colour', async () => {
  const { container } = render(<SwatchGroup defaultValue="teal" />)
  expect(screen.getByRole('radiogroup', { name: 'Color' })).toBeInTheDocument()
  expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(projectColors.map((c) => c.charAt(0).toUpperCase() + c.slice(1)))
  expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked()
  expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1)
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.04 SwatchGroup has one Tab stop; arrows move, select and wrap', async () => {
  const onChange = vi.fn()
  render(
    <>
      <button>before</button>
      <SwatchGroup defaultValue="cobalt" onChange={onChange} />
      <button>after</button>
    </>,
  )
  await userEvent.tab()
  await userEvent.tab()
  expect(screen.getByRole('radio', { name: 'Cobalt' })).toHaveFocus()
  await userEvent.keyboard('{ArrowRight}')
  expect(screen.getByRole('radio', { name: 'Violet' })).toHaveFocus()
  expect(onChange).toHaveBeenLastCalledWith('violet')
  await userEvent.keyboard('{ArrowUp}{ArrowUp}')
  expect(screen.getByRole('radio', { name: 'Teal' })).toHaveFocus()
  expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked()
  await userEvent.tab()
  expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
})

test('T03.04 SwatchGroup takes a label and a smaller palette', () => {
  render(<SwatchGroup label="Project colour" colors={['rose', 'amber']} value="amber" />)
  expect(screen.getByRole('radiogroup', { name: 'Project colour' })).toBeInTheDocument()
  expect(screen.getAllByRole('radio')).toHaveLength(2)
  expect(screen.getByRole('radio', { name: 'Amber' })).toBeChecked()
})

test('T03.04 an archived (disabled) SwatchGroup cannot be changed (negative)', async () => {
  const onChange = vi.fn()
  render(<SwatchGroup value="green" disabled onChange={onChange} />)
  for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  await userEvent.click(screen.getByRole('radio', { name: 'Rose' }))
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.getByRole('radio', { name: 'Green' })).toBeChecked()
})

test('TR-019 SwatchGroup disabledTitle is every swatch\'s hover text only while disabled; names stay the colours', () => {
  const { rerender } = render(<SwatchGroup defaultValue="teal" disabled disabledTitle="Not now" />)
  const radios = screen.getAllByRole('radio')
  expect(radios.map((r) => r.getAttribute('title'))).toEqual(Array(6).fill('Not now'))
  expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(projectColors.map((c) => c.charAt(0).toUpperCase() + c.slice(1)))
  rerender(<SwatchGroup defaultValue="teal" disabledTitle="Not now" />)
  expect(screen.getAllByRole('radio').map((r) => r.getAttribute('title'))).toEqual(projectColors.map((c) => c.charAt(0).toUpperCase() + c.slice(1)))
})
