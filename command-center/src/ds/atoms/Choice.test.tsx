import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Choice } from './Choice'

test('T16.01 Choice is a native radio in a label with the description linked', async () => {
  const { container } = render(<Choice name="g" value="a" label="Keep the branch" description="Claude stays where it is." />)
  const input = screen.getByRole('radio', { name: /^Keep the branch/ })
  expect(input.closest('label')).toHaveClass('cc-choice')
  expect(input).toHaveAccessibleDescription('Claude stays where it is.')
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.01 Choice type checkbox toggles with Space and shows the check mark', async () => {
  const user = userEvent.setup()
  const { container } = render(<Choice type="checkbox" label="Notify me" />)
  const box = screen.getByRole('checkbox', { name: 'Notify me' })
  await user.tab()
  await user.keyboard(' ')
  expect(box).toBeChecked()
  expect(container.querySelector('.cc-choice__mark--box')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelector('.cc-choice__mark--box svg')).not.toBeNull()
})

test('T16.01 arrow keys move within a radio group; a click on the label selects', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Choice name="g" value="a" label="One" defaultChecked />
      <Choice name="g" value="b" label="Two" />
    </>,
  )
  await user.tab()
  await user.keyboard('{ArrowDown}')
  expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked()
  await user.click(screen.getByText('One'))
  expect(screen.getByRole('radio', { name: 'One' })).toBeChecked()
})

test('T16.01 a disabled Choice ignores clicks and says so in its class (negative)', async () => {
  const user = userEvent.setup()
  const { container } = render(<Choice label="Off" disabled />)
  await user.click(screen.getByText('Off'))
  expect(screen.getByRole('radio')).not.toBeChecked()
  expect(container.querySelector('.cc-choice')).toHaveClass('cc-choice--disabled')
})

test('T16.01 Choice children render below the row, outside the label', () => {
  render(
    <Choice label="Other" name="g">
      <input aria-label="Other answer" />
    </Choice>,
  )
  expect(screen.getByLabelText('Other answer').closest('label')).toBeNull()
})

test('T16.01 a controlled Choice follows checked and reports onChange', async () => {
  const user = userEvent.setup()
  let seen = ''
  render(<Choice label="Ctl" value="v" checked={false} onChange={(e) => (seen = e.target.value)} />)
  await user.click(screen.getByRole('radio'))
  expect(seen).toBe('v')
  expect(screen.getByRole('radio')).not.toBeChecked()
})
