import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { PermissionCard, type PermissionCardProps } from './PermissionCard'

const diff = {
  file: 'src/calc.py',
  added: 1,
  removed: 1,
  lines: [
    { t: 'ctx' as const, n: 1, text: 'def add(a, b):' },
    { t: 'del' as const, n: 2, text: '    return a - b' },
    { t: 'add' as const, n: 2, text: '    return a + b' },
  ],
}

const command: PermissionCardProps = { kind: 'command', title: 'Claude wants to run a command', what: 'Run `npm test`?', tool: 'Bash', code: 'npm test', rule: 'npm test', ruleScope: "this folder's local Claude settings" }

test('T16.08 a pending card is a section named by its heading and described by its body', async () => {
  const { container } = render(<PermissionCard {...command} />)
  const card = screen.getByRole('region', { name: 'Claude wants to run a command' })
  expect(card.tagName).toBe('SECTION')
  expect(card).toHaveAccessibleDescription(/npm test/)
  expect(screen.getByRole('heading', { name: 'Claude wants to run a command' })).toHaveAttribute('tabindex', '-1')
  expect(screen.getByRole('region', { name: 'Command; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Tell Claude what to do instead', 'Allow once', 'Always allow', 'Deny'])
  expect(screen.getByText(/saved in this folder's local Claude settings/)).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.08 Always allow is only rendered when Claude offers a rule', () => {
  render(<PermissionCard {...command} rule={undefined} />)
  expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Allow once' })).toBeInTheDocument()
})

test('T16.08 the note is a disclosure that shows the optional field and moves focus to it', async () => {
  const user = userEvent.setup()
  const onNoteOpen = vi.fn()
  render(<PermissionCard {...command} onNoteOpen={onNoteOpen} />)
  const open = screen.getByRole('button', { name: 'Tell Claude what to do instead' })
  expect(open).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('textbox')).toBeNull()
  await user.click(open)
  const field = screen.getByRole('textbox', { name: /Tell Claude what to do instead\s*\(optional\)/ })
  expect(open).toHaveAttribute('aria-controls', field.id)
  expect(onNoteOpen).toHaveBeenCalledOnce()
  await vi.waitFor(() => expect(field).toHaveFocus())
})

test('T16.08 each receipt is a group named by the question line and the outcome in words', async () => {
  const cases: Array<[PermissionCardProps, string]> = [
    [{ ...command, state: 'allowed' }, 'Run `npm test`? Allowed once'],
    [{ ...command, state: 'always' }, 'Run `npm test`? Always allowed: npm test'],
    [{ ...command, state: 'denied', note: 'use pnpm' }, 'Run `npm test`? Denied: “use pnpm”'],
    [{ ...command, state: 'cancelled' }, 'Run `npm test`? Claude no longer needs this.'],
    [{ ...command, state: 'lost' }, 'Run `npm test`? Cancelled when the background helper stopped. Claude asks again when it continues.'],
    [{ ...command, state: 'unreadable' }, "Run `npm test`? Command Center couldn't read this request, so it told Claude no."],
    [{ ...command, kind: 'plan', title: 'Claude has a plan', what: 'Claude has a plan', state: 'allowed' }, 'Claude has a plan Plan approved'],
    [{ ...command, kind: 'plan', title: 'Claude has a plan', what: 'Claude has a plan', state: 'denied' }, 'Claude has a plan Kept planning'],
  ]
  for (const [props, name] of cases) {
    const { container, unmount } = render(<PermissionCard {...props} time="10:42" />)
    expect(screen.getByRole('group', { name })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
    unmount()
  }
})

test('T16.08 a diff is a focusable region and its signs are text', async () => {
  const { container } = render(<PermissionCard kind="edit" title="Claude wants to edit a file" tool="Edit" diff={diff} />)
  const region = screen.getByRole('region', { name: 'Changes to src/calc.py; use arrow keys to scroll' })
  expect(region).toHaveAttribute('tabindex', '0')
  expect(region).toHaveTextContent('+ return a + b')
  expect(region).toHaveTextContent('− return a - b')
  expect(screen.getByText('src/calc.py: 1 removed, 1 added')).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.08 plan buttons call onAllow, onAllowAsk and onDeny; there is no Always allow', async () => {
  const user = userEvent.setup()
  const [onAllow, onAllowAsk, onDeny] = [vi.fn(), vi.fn(), vi.fn()]
  render(
    <PermissionCard kind="plan" title="Claude has a plan" rule="ignored" onAllow={onAllow} onAllowAsk={onAllowAsk} onDeny={onDeny}>
      <p>Step one</p>
    </PermissionCard>,
  )
  expect(screen.queryByRole('button', { name: 'Always allow' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Start with Accept edits' }))
  await user.click(screen.getByRole('button', { name: 'Start and ask before edits' }))
  await user.click(screen.getByRole('button', { name: 'Keep planning' }))
  expect([onAllow, onAllowAsk, onDeny].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  await user.click(screen.getByRole('button', { name: 'Tell Claude what to change' }))
  expect(screen.getByRole('textbox', { name: /Tell Claude what to change/ })).toBeInTheDocument()
})

test('T16.08 Allow once, Always allow and Deny call their handlers', async () => {
  const user = userEvent.setup()
  const [onAllow, onAlways, onDeny] = [vi.fn(), vi.fn(), vi.fn()]
  render(<PermissionCard {...command} onAllow={onAllow} onAlways={onAlways} onDeny={onDeny} />)
  await user.click(screen.getByRole('button', { name: 'Allow once' }))
  await user.click(screen.getByRole('button', { name: 'Always allow' }))
  await user.click(screen.getByRole('button', { name: 'Deny' }))
  expect([onAllow, onAlways, onDeny].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
})

test('T16.08 busy and disabled block every button', async () => {
  const user = userEvent.setup()
  const [onAllow, onAlways, onDeny] = [vi.fn(), vi.fn(), vi.fn()]
  const view = render(<PermissionCard {...command} busy onAllow={onAllow} onAlways={onAlways} onDeny={onDeny} />)
  expect(screen.getByRole('button', { name: 'Allow once' })).toHaveAttribute('aria-busy', 'true')
  for (const name of ['Allow once', 'Always allow', 'Deny']) await user.click(screen.getByRole('button', { name }))
  view.rerender(<PermissionCard {...command} disabled onAllow={onAllow} onAlways={onAlways} onDeny={onDeny} />)
  for (const name of ['Allow once', 'Always allow', 'Deny']) {
    expect(screen.getByRole('button', { name })).toBeDisabled()
    await user.click(screen.getByRole('button', { name }))
  }
  expect([onAllow, onAlways, onDeny].map((f) => f.mock.calls.length)).toEqual([0, 0, 0])
})

test('T16.08 Escape inside a pending card changes nothing', async () => {
  const user = userEvent.setup()
  render(<PermissionCard {...command} docked />)
  screen.getByRole('button', { name: 'Allow once' }).focus()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('region', { name: 'Claude wants to run a command' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Allow once' })).toHaveFocus()
})

test('T16.08 a kind it does not know falls back to "other"; every kind has axe-clean markup', async () => {
  const kinds = ['command', 'edit', 'read', 'web', 'plan', 'other'] as const
  for (const kind of kinds) {
    const { container, unmount } = render(<PermissionCard kind={kind} title={`Heading ${kind}`} path="src/a.ts" summary="Why" />)
    expect(screen.getByRole('region', { name: `Heading ${kind}` })).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
    unmount()
  }
})

test('T16.22 docked: head, scroll and foot parts; the rule is above the actions and the note link is in the middle', () => {
  const { container } = render(<PermissionCard {...command} docked />)
  const card = container.querySelector<HTMLElement>('.cc-prompt--docked')!
  expect(Array.from(card.children).map((c) => c.className.split(' ')[0])).toEqual(['cc-prompt__head', 'cc-prompt__scroll', 'cc-prompt__foot'])
  const scroll = card.querySelector<HTMLElement>('.cc-prompt__scroll')!
  const foot = card.querySelector<HTMLElement>('.cc-prompt__foot')!
  expect(scroll).not.toHaveAttribute('tabindex')
  expect(within(scroll).getByText('npm test')).toBeInTheDocument()
  expect(within(scroll).getByRole('button', { name: 'Tell Claude what to do instead' })).toBeInTheDocument()
  expect(Array.from(foot.children).map((c) => c.className.split(' ')[0])).toEqual(['cc-prompt__rule', 'cc-prompt__actions'])
  expect(within(foot).getAllByRole('button').map((b) => b.textContent)).toEqual(['Allow once', 'Always allow', 'Deny'])
})

test('T16.22 docked: Tab goes heading, command, note link, Allow once, Always allow, Deny', async () => {
  const user = userEvent.setup()
  render(<PermissionCard {...command} docked />)
  screen.getByRole('heading').focus()
  const order: string[] = []
  for (let i = 0; i < 5; i++) {
    await user.tab()
    order.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
  }
  expect(order).toEqual(['Command; use arrow keys to scroll', 'Tell Claude what to do instead', 'Allow once', 'Always allow', 'Deny'])
})

test('T16.22 the note box stays in the middle and the plan card keeps its buttons in the foot', () => {
  const { container } = render(<PermissionCard {...command} docked noteOpen />)
  expect(container.querySelector<HTMLElement>('.cc-prompt__scroll')!.contains(screen.getByRole('textbox'))).toBe(true)
  const plan = render(<PermissionCard kind="plan" title="Plan ready" docked />)
  const foot = plan.container.querySelector<HTMLElement>('.cc-prompt__foot')!
  expect(within(foot).getAllByRole('button').map((b) => b.textContent)).toEqual(['Start with Accept edits', 'Start and ask before edits', 'Keep planning'])
  expect(foot.querySelector('.cc-prompt__rule')).toBeNull()
})

test('T16.22 not docked: no docked class, so no scroller', () => {
  const { container } = render(<PermissionCard {...command} />)
  expect(container.querySelector('.cc-prompt--docked')).toBeNull()
})
