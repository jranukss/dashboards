import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { QuestionCard, type QuestionAnswer, type QuestionItem } from './QuestionCard'

const questions: QuestionItem[] = [
  { id: 'q1', header: 'Branch', question: 'Which branch should Claude use?', options: [{ label: 'main', description: 'The default' }, { label: 'develop' }] },
  { id: 'q2', header: 'Checks', question: 'Which checks should run?', multi: true, options: [{ label: 'Lint' }, { label: 'Tests' }] },
]

function Harness({ onSubmit = () => {}, initial = {} }: { onSubmit?: () => void; initial?: Record<string, QuestionAnswer> }) {
  const [answers, setAnswers] = useState(initial)
  return <QuestionCard questions={questions} answers={answers} onChange={(id, a) => setAnswers((s) => ({ ...s, [id]: a }))} onSubmit={onSubmit} />
}

test('T16.08 the card is a section named by its heading; each question is a fieldset with a legend', async () => {
  const { container } = render(<Harness />)
  expect(screen.getByRole('region', { name: 'Claude has 2 questions' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Claude has 2 questions' })).toHaveAttribute('tabindex', '-1')
  expect(screen.getByRole('group', { name: /Which branch should Claude use\?/ }).tagName).toBe('FIELDSET')
  expect(screen.getByRole('group', { name: /Which checks should run\?/ })).toBeInTheDocument()
  expect(screen.getByText('Choose all that apply')).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.08 one question reads "Claude has a question"', () => {
  render(<QuestionCard questions={[questions[0]]} />)
  expect(screen.getByRole('heading', { name: 'Claude has a question' })).toBeInTheDocument()
})

test('T16.08 single questions use radios, multi questions use checkboxes, and Other is last with its input', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const branch = within(screen.getByRole('group', { name: /Which branch/ }))
  expect(branch.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['main', 'develop', '__other'])
  const checks = within(screen.getByRole('group', { name: /Which checks/ }))
  expect(checks.getAllByRole('checkbox')).toHaveLength(3)
  await user.click(branch.getByRole('radio', { name: /^main/ }))
  await user.click(branch.getByRole('radio', { name: 'develop' }))
  expect(branch.getByRole('radio', { name: /^main/ })).not.toBeChecked()
  await user.click(checks.getByRole('checkbox', { name: 'Lint' }))
  await user.click(checks.getByRole('checkbox', { name: 'Tests' }))
  await user.click(checks.getByRole('checkbox', { name: 'Lint' }))
  expect(checks.getByRole('checkbox', { name: 'Lint' })).not.toBeChecked()
  expect(checks.getByRole('checkbox', { name: 'Tests' })).toBeChecked()
  expect(screen.queryByRole('textbox')).toBeNull()
  await user.click(branch.getByRole('radio', { name: 'Other' }))
  await user.type(screen.getByRole('textbox', { name: 'Your answer to: Which branch should Claude use?' }), 'feature/x')
  expect(screen.getByRole('textbox', { name: /Which branch/ })).toHaveValue('feature/x')
  expect(branch.getByRole('radio', { name: 'develop' })).not.toBeChecked()
})

test('T16.24 Other with only zero-width spaces, a lone mark or a blank keeps Send answers disabled', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const send = screen.getByRole('button', { name: 'Send answers' })
  await user.click(within(screen.getByRole('group', { name: /Which branch/ })).getByRole('radio', { name: 'develop' }))
  await user.click(within(screen.getByRole('group', { name: /Which checks/ })).getByRole('checkbox', { name: 'Other' }))
  const other = screen.getByRole('textbox', { name: /Which checks/ })
  for (const text of ['\u200b\u200b', '\ufe0f', '\u0301', '\u2800', '\u3164']) {
    await user.clear(other)
    await user.click(other)
    await user.paste(text)
    expect(send, JSON.stringify(text)).toBeDisabled()
    expect(screen.getByText('Answer every question to send.')).toBeVisible()
  }
})

test('T16.24 Other with a combining accent on a letter enables it', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(within(screen.getByRole('group', { name: /Which branch/ })).getByRole('radio', { name: 'develop' }))
  await user.click(within(screen.getByRole('group', { name: /Which checks/ })).getByRole('checkbox', { name: 'Other' }))
  await user.click(screen.getByRole('textbox', { name: /Which checks/ }))
  await user.paste('e\u0301')
  expect(screen.getByRole('button', { name: 'Send answers' })).toBeEnabled()
})

test('T16.08 Send answers stays disabled, with its reason as its description, until every question is answered; empty Other does not count', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<Harness onSubmit={onSubmit} />)
  const send = screen.getByRole('button', { name: 'Send answers' })
  expect(send).toBeDisabled()
  expect(send).toHaveAccessibleDescription('Answer every question to send.')
  expect(screen.getByText('Answer every question to send.')).toBeVisible()
  await user.click(within(screen.getByRole('group', { name: /Which branch/ })).getByRole('radio', { name: 'develop' }))
  const checks = within(screen.getByRole('group', { name: /Which checks/ }))
  await user.click(checks.getByRole('checkbox', { name: 'Other' }))
  await user.type(screen.getByRole('textbox', { name: /Which checks/ }), '   ')
  expect(send).toBeDisabled()
  await user.type(screen.getByRole('textbox', { name: /Which checks/ }), 'Types')
  expect(send).toBeEnabled()
  expect(send).not.toHaveAttribute('aria-describedby')
  expect(screen.queryByText('Answer every question to send.')).toBeNull()
  await user.click(send)
  expect(onSubmit).toHaveBeenCalledOnce()
})

test('T16.08 busy disables the options and the send button; Escape changes nothing', async () => {
  const user = userEvent.setup()
  render(<QuestionCard questions={questions} busy docked answers={{ q1: { values: ['main'], other: null }, q2: { values: ['Lint'], other: null } }} />)
  for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Send answers' })).toHaveAttribute('aria-busy', 'true')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('region', { name: 'Claude has 2 questions' })).toBeInTheDocument()
})

test('T16.08 the answered receipt is a group with a definition list of the answers', async () => {
  const { container } = render(
    <QuestionCard
      state="answered"
      time="10:42"
      questions={questions}
      answers={{ q1: { values: ['main'], other: null }, q2: { values: ['Lint'], other: 'Types' } }}
    />,
  )
  const receipt = screen.getByRole('group', { name: 'Answered: Claude has 2 questions' })
  expect(within(receipt).getByText('Branch').tagName).toBe('DT')
  expect(within(receipt).getByText('main').tagName).toBe('DD')
  expect(within(receipt).getByText('Lint, Types').tagName).toBe('DD')
  expect(screen.queryByRole('button')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.08 cancelled and lost receipts say so in words', async () => {
  const view = render(<QuestionCard state="cancelled" questions={questions} />)
  expect(screen.getByRole('group', { name: 'Claude has 2 questions: Claude no longer needs this.' })).toBeInTheDocument()
  view.rerender(<QuestionCard state="lost" questions={questions} />)
  expect(screen.getByRole('group', { name: /Cancelled when the background helper stopped/ })).toBeInTheDocument()
  expect(await axe(view.container)).toHaveNoViolations()
})

test('T16.22 docked: the questions are in the middle, Send answers and its reason in the foot', () => {
  const { container } = render(<QuestionCard questions={questions} docked />)
  const card = container.querySelector<HTMLElement>('.cc-prompt--docked')!
  expect(Array.from(card.children).map((c) => c.className.split(' ')[0])).toEqual(['cc-prompt__head', 'cc-prompt__scroll', 'cc-prompt__foot'])
  const scroll = card.querySelector<HTMLElement>('.cc-prompt__scroll')!
  const foot = card.querySelector<HTMLElement>('.cc-prompt__foot')!
  expect(scroll).not.toHaveAttribute('tabindex')
  expect(within(scroll).getAllByRole('group')).toHaveLength(2)
  expect(within(foot).getByRole('button', { name: 'Send answers' })).toBeDisabled()
  expect(within(foot).getByText('Answer every question to send.')).toBeInTheDocument()
  expect(foot.querySelector('.cc-prompt__actions')).not.toBeNull()
})
