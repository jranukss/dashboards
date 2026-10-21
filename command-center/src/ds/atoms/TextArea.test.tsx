import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { TextArea } from './TextArea'

test('T03.03 TextArea is a multi-line textbox named by its label', async () => {
  const { container } = render(
    <>
      <label htmlFor="d">Details</label>
      <TextArea id="d" rows={4} />
    </>,
  )
  const area = screen.getByRole('textbox', { name: 'Details' })
  expect(area.tagName).toBe('TEXTAREA')
  expect(area).toHaveClass('cc-textarea', 'cc-focus')
  expect(area).toHaveAttribute('rows', '4')
  expect(area).not.toHaveAttribute('aria-invalid')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 in a TextArea Enter adds a line (the composer decides what sends)', async () => {
  render(<TextArea aria-label="Reply" />)
  await userEvent.tab()
  await userEvent.keyboard('one{Enter}two')
  expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveValue('one\ntwo')
})

test('T03.03 a heading can name a TextArea', async () => {
  const { container } = render(
    <>
      <h2 id="h">CLAUDE.md</h2>
      <TextArea aria-labelledby="h" className="mono" />
    </>,
  )
  expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveClass('cc-textarea', 'mono')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 an invalid TextArea has aria-invalid; disabled and read-only ones cannot be edited (negative)', async () => {
  render(
    <>
      <TextArea aria-label="Instructions" invalid />
      <TextArea aria-label="Archived details" readOnly defaultValue="Done" />
      <TextArea aria-label="Off" disabled />
    </>,
  )
  expect(screen.getByRole('textbox', { name: 'Instructions' })).toHaveAttribute('aria-invalid', 'true')
  const readOnly = screen.getByRole('textbox', { name: 'Archived details' })
  await userEvent.type(readOnly, 'x')
  expect(readOnly).toHaveValue('Done')
  expect(screen.getByRole('textbox', { name: 'Off' })).toBeDisabled()
})
