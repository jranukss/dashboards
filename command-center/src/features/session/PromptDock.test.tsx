import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { ChatPrompt } from '../../../shared/chat.ts'
import { PromptDock } from './PromptDock.tsx'

const answer = vi.hoisted(() => vi.fn())
vi.mock('../../data/sessions.ts', async (original) => ({ ...(await original<typeof import('../../data/sessions.ts')>()), answerPrompt: answer }))

const RULE = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' }]
const permission = (over: Partial<ChatPrompt> = {}): ChatPrompt => ({ promptId: 'p1', kind: 'permission', toolName: 'Bash', summary: 'npm test', input: { command: 'npm test' }, suggestions: [], allowAlways: false, line: 'Run `npm test`?', at: 1, ...over })
const questions = [
  { question: 'Which layout do you want?', header: 'Layout', multiSelect: false, options: [{ label: 'Keep it', description: 'Keep the current layout' }, { label: 'Split it', description: 'Split the page in two' }] },
  { question: 'Which checks should run?', header: 'Checks', multiSelect: true, options: [{ label: 'Lint' }, { label: 'Tests' }, { label: 'Types' }] },
]
const question = (over: Partial<ChatPrompt> = {}): ChatPrompt => ({ promptId: 'q1', kind: 'question', toolName: 'AskUserQuestion', summary: '', input: { questions }, suggestions: [], allowAlways: false, line: 'Which layout do you want? (+1 more)', at: 2, ...over })
const plan = (over: Partial<ChatPrompt> = {}): ChatPrompt => ({ promptId: 'l1', kind: 'plan', toolName: 'ExitPlanMode', summary: '1. Read the code\n2. Fix it', input: { plan: '1. Read the code\n2. Fix it' }, suggestions: [], allowAlways: false, line: "Approve Claude's plan?", at: 3, ...over })

const dock = (prompts: ChatPrompt[], unreachable = false) => <PromptDock sessionId="s-1" prompts={prompts} unreachable={unreachable} />
const button = (name: string | RegExp) => screen.getByRole('button', { name })

afterEach(() => answer.mockReset())

describe('T16.03 the dock', () => {
  test('nothing waits, nothing is drawn', () => {
    const { container } = render(dock([]))
    expect(container).toBeEmptyDOMElement()
  })

  test('two requests dock oldest first, each card docked and named by its heading (AC 10)', () => {
    render(dock([permission(), question()]))
    const cards = [...document.querySelectorAll<HTMLElement>('.cc-session__dock > section')]
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual(['Claude wants to run a command', 'Claude has 2 questions'])
    expect(cards.every((card) => card.classList.contains('cc-prompt--docked'))).toBe(true)
    // The oldest card's heading is the first heading in the dock: the one Respond and the Requests stop focus.
    expect(document.querySelector('.cc-session__dock .cc-prompt__title')).toHaveTextContent('Claude wants to run a command')
  })

  test('the card leaves the dock when the request is no longer pending, and the other keeps its place', () => {
    const { rerender } = render(dock([permission(), permission({ promptId: 'p2', summary: 'ls', line: 'Run `ls`?' })]))
    expect(document.querySelectorAll('.cc-prompt__title')).toHaveLength(2)
    rerender(dock([permission({ promptId: 'p2', summary: 'ls', line: 'Run `ls`?' })]))
    expect(document.querySelectorAll('.cc-prompt__title')).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Claude wants to run a command' })).toHaveTextContent('ls')
  })

  test('a card never takes focus on arrival, and one answered while typing leaves focus alone (AC 13)', () => {
    const { rerender } = render(
      <>
        <textarea aria-label="Message" />
        {dock([])}
      </>,
    )
    const box = screen.getByRole('textbox', { name: 'Message' })
    box.focus()
    rerender(
      <>
        <textarea aria-label="Message" />
        {dock([permission()])}
      </>,
    )
    expect(box).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Claude wants to run a command' })).not.toHaveFocus()
  })
})

describe('T16.03 permission cards', () => {
  test('Allow once, Deny and Always allow only when Claude offered a rule, with where it is saved (AC 1, AC 5)', async () => {
    const { rerender } = render(dock([permission()]))
    expect(screen.getByText('npm test')).toBeInTheDocument()
    expect(button('Allow once')).toBeInTheDocument()
    expect(button('Deny')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull()

    rerender(dock([permission({ suggestions: RULE, allowAlways: true })]))
    expect(button('Always allow')).toHaveAccessibleDescription("npm test · saved in this folder's local Claude settings")

    // The helper says no rule can be saved: the button is not offered even though a suggestion came.
    rerender(dock([permission({ suggestions: RULE, allowAlways: false })]))
    expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull()
  })

  test('Allow once, Always allow and Deny send their replies to this session and this request', async () => {
    answer.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(dock([permission({ suggestions: RULE, allowAlways: true })]))
    await user.click(button('Allow once'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'p1', { allow: 'once' })
    await user.click(button('Always allow'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'p1', { allow: 'always' })
    await user.click(button('Deny'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'p1', { deny: '' })
  })

  test('Tell Claude what to do instead opens the note, and Deny sends it (AC 3)', async () => {
    answer.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(dock([permission()]))
    const toggle = button('Tell Claude what to do instead')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    await user.type(await screen.findByRole('textbox', { name: /Tell Claude what to do instead/ }), '  Use pnpm ')
    await user.click(button('Deny'))
    expect(answer).toHaveBeenCalledWith('s-1', 'p1', { deny: 'Use pnpm' })
  })

  test('the buttons wait while the answer is on its way', async () => {
    let finish: (value: { ok: true }) => void = () => {}
    answer.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const user = userEvent.setup()
    render(dock([permission()]))
    await user.click(button('Allow once'))
    expect(button('Allow once')).toHaveAttribute('aria-disabled', 'true')
    expect(button('Deny')).toBeDisabled()
    await user.click(button('Allow once'))
    expect(answer).toHaveBeenCalledTimes(1)
    finish({ ok: true })
    await vi.waitFor(() => expect(button('Deny')).toBeEnabled())
  })

  test('an edit shows what changes, a web page its address, a file its path', () => {
    render(dock([permission({ promptId: 'e', toolName: 'Edit', line: 'Edit calc.py?', summary: 'calc.py\n--- old\nx = 1\n+++ new\nx = 3' }), permission({ promptId: 'w', toolName: 'WebFetch', line: 'Open example.com?', summary: 'https://example.com/a?b=c' }), permission({ promptId: 'f', toolName: 'Write', line: 'Create src/new.ts?', summary: 'src/new.ts' })]))
    expect(screen.getByRole('region', { name: 'Changes to calc.py; use arrow keys to scroll' })).toHaveTextContent('x = 3')
    expect(screen.getByText('calc.py: 1 removed, 1 added')).toBeInTheDocument()
    expect(screen.getByText('https://example.com/a?b=c')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Claude wants to create a file' })).toBeInTheDocument()
    expect(screen.getByText('src/new.ts')).toBeInTheDocument()
  })

  test('a refused answer shows the reason under the card; one that lost to another window shows nothing (AC 12, negative)', async () => {
    const user = userEvent.setup()
    render(dock([permission()]))
    answer.mockResolvedValueOnce({ ok: false, status: 400, error: 'Always allow is not available for this request.' })
    await user.click(button('Allow once'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Always allow is not available for this request.')

    answer.mockResolvedValueOnce({ ok: true })
    await user.click(button('Allow once'))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

    answer.mockResolvedValueOnce({ ok: false, status: 404, error: 'That request is not waiting any more.' })
    await user.click(button('Allow once'))
    await vi.waitFor(() => expect(button('Allow once')).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('Escape does not dismiss a pending card (AC 13)', async () => {
    const user = userEvent.setup()
    render(dock([permission()]))
    await user.tab()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('region', { name: 'Claude wants to run a command' })).toBeInTheDocument()
    expect(answer).not.toHaveBeenCalled()
  })
})

describe('T16.03 question cards', () => {
  test('Send answers is off with its reason until every question has an answer, and Other with no text is not one (AC 5)', async () => {
    const user = userEvent.setup()
    render(dock([question()]))
    const send = button('Send answers')
    expect(send).toBeDisabled()
    expect(send).toHaveAccessibleDescription('Answer every question to send.')
    await user.click(screen.getByRole('radio', { name: /Keep it/ }))
    expect(send).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Other' }))
    expect(send).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Your answer to: Which checks should run?' }), 'Vitest')
    expect(send).toBeEnabled()
  })

  test('one option, two in the multi-select and Other text are sent keyed by the questions (AC 4)', async () => {
    answer.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(dock([question()]))
    await user.click(screen.getByRole('radio', { name: /Split it/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Lint' }))
    await user.click(screen.getByRole('checkbox', { name: 'Tests' }))
    await user.click(screen.getByRole('checkbox', { name: 'Other' }))
    await user.type(screen.getByRole('textbox', { name: 'Your answer to: Which checks should run?' }), '  Vitest ')
    await user.click(button('Send answers'))
    expect(answer).toHaveBeenCalledWith('s-1', 'q1', { answers: { 'Which layout do you want?': 'Split it', 'Which checks should run?': ['Lint', 'Tests', 'Vitest'] } })
  })

  test('Other on a single-choice question replaces the option, and its text is the answer', async () => {
    answer.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(dock([question({ input: { questions: [questions[0]] } })]))
    await user.click(screen.getByRole('radio', { name: /Keep it/ }))
    await user.click(screen.getByRole('radio', { name: 'Other' }))
    await user.type(screen.getByRole('textbox', { name: 'Your answer to: Which layout do you want?' }), 'Three columns')
    await user.click(button('Send answers'))
    expect(answer).toHaveBeenCalledWith('s-1', 'q1', { answers: { 'Which layout do you want?': 'Three columns' } })
  })

  test('the server refusing the answers shows its reason under the card (C-Q-1)', async () => {
    answer.mockResolvedValue({ ok: false, status: 400, error: 'Answer every question to send.' })
    const user = userEvent.setup()
    render(dock([question({ input: { questions: [questions[0]] } })]))
    await user.click(screen.getByRole('radio', { name: /Keep it/ }))
    await user.click(button('Send answers'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Answer every question to send.')
  })
})

describe('T16.03 plan cards', () => {
  test('the plan shows in full, and the three buttons send the mode or keep planning with the note (AC 6)', async () => {
    answer.mockResolvedValue({ ok: true })
    const user = userEvent.setup()
    render(dock([plan({ summary: '## Steps\n\n1. Read the code\n2. Fix it' })]))
    expect(screen.getByRole('heading', { name: 'Claude has a plan' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Steps' })).toBeInTheDocument()
    expect(screen.getByText('Fix it')).toBeInTheDocument()
    await user.click(button('Start with Accept edits'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'l1', { plan: 'acceptEdits' })
    await user.click(button('Start and ask before edits'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'l1', { plan: 'default' })
    await user.click(button('Tell Claude what to change'))
    await user.type(await screen.findByRole('textbox', { name: /Tell Claude what to change/ }), 'Add tests first')
    await user.click(button('Keep planning'))
    expect(answer).toHaveBeenLastCalledWith('s-1', 'l1', { deny: 'Add tests first' })
  })
})

describe('T16.03 the helper is out of reach', () => {
  test('every control is disabled and the reason is written in the dock (C-CHAT-15)', async () => {
    const user = userEvent.setup()
    render(dock([permission({ suggestions: RULE, allowAlways: true }), question(), plan()], true))
    expect(screen.getByText("Can't send right now: Command Center is reconnecting to its background helper.")).toBeInTheDocument()
    for (const name of ['Allow once', 'Always allow', 'Deny', 'Start with Accept edits', 'Start and ask before edits', 'Keep planning', 'Send answers']) expect(button(name)).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Keep it/ })).toBeDisabled()
    await user.click(button('Allow once'))
    expect(answer).not.toHaveBeenCalled()
  })

  test('the reason goes and the buttons work again when the helper is back (negative)', () => {
    const { rerender } = render(dock([permission()], true))
    rerender(dock([permission()], false))
    expect(screen.queryByText(/reconnecting to its background helper/)).toBeNull()
    expect(button('Allow once')).toBeEnabled()
  })
})
