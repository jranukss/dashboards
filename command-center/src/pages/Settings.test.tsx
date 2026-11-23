import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../shared/commands.ts'
import type { CostSummary } from '../../shared/costs.ts'
import type { MachineReport } from '../../shared/machine.ts'
import type { Project, Settings as SettingsData } from '../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../data/useCanSave.ts'
import { initialQueue } from '../features/toasts/queue.ts'
import { toastStore } from '../features/toasts/useToast.ts'
import { Settings } from './Settings.tsx'

let canSave = true
const sent: Command[] = []
const settings: SettingsData = { openIn: 'desktop', terminal: 'wt', assistantModel: 'opus', theme: 'system' }
const lax: Project = { id: 'p-1', name: 'Playground', color: 'cobalt', folder: 'C:\\work', createdAt: 1, rev: 1, allowCommands: true }
const plain: Project = { ...lax, id: 'p-2', name: 'Quiet', allowCommands: undefined }
let projects: Project[]

vi.mock('../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../data/useCanSave.ts')>()), useCanSave: () => canSave }))
vi.mock('../data/cache.ts', () => ({
  useLoaded: () => true,
  useFields: () => ({ settings }),
  useProjects: () => ({ active: projects, archived: [] }),
}))
vi.mock('../data/commands.ts', () => ({
  send: vi.fn(async (command: Command) => {
    sent.push(command)
    return { kind: 'ok', result: { changed: [] } }
  }),
}))

const report = (rows: MachineReport['rows']): MachineReport => ({ rows, checkedAt: '2026-11-09T10:00:00Z' })
const cli = { id: 'claude-cli', label: 'Claude CLI', state: 'found', path: 'C:\\bin\\claude.exe', reason: 'On PATH' } as const
const terminal = { id: 'terminal', label: 'Terminal', state: 'found', path: 'C:\\win\\wt.exe', reason: 'Windows Terminal' } as const
let machine: MachineReport
let costs: CostSummary

beforeEach(() => {
  canSave = true
  sent.length = 0
  projects = [lax, plain]
  machine = report([cli, terminal])
  toastStore.reset()
  costs = { days: 7, totalCostUsd: 1.844, calls: 212, kinds: { assistant: 31, 'command-bar': 40, calendar: 141, conversation: 0 } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url) === '/api/host') return new Response('{}', { status: 404 })
      return String(url).startsWith('/api/claude/costs') ? new Response(JSON.stringify(costs)) : new Response(JSON.stringify(machine))
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const page = () => (
  <MemoryRouter>
    <Settings />
  </MemoryRouter>
)
const renderPage = async () => {
  const view = render(page())
  await screen.findByText('Claude CLI')
  return view
}

describe('Settings', () => {
  it('T12.01 saving controls are disabled with the reason while the server is unreachable, and work again after (AC 7)', async () => {
    const user = userEvent.setup()
    canSave = false
    const { rerender } = await renderPage()
    const theme = screen.getByRole('radiogroup', { name: 'Theme' })
    for (const radio of within(theme).getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(theme.parentElement).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(screen.getByRole('radiogroup', { name: 'Open in Claude uses' }).parentElement).toHaveAttribute('title', CANNOT_SAVE_REASON)
    for (const name of ['Terminal', 'Model']) {
      expect(screen.getByRole('combobox', { name })).toBeDisabled()
      expect(screen.getByRole('combobox', { name })).toHaveAttribute('title', CANNOT_SAVE_REASON)
    }
    await user.click(within(theme).getByRole('radio', { name: 'Dark' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'sonnet')
    expect(sent).toEqual([])

    canSave = true
    rerender(page())
    expect(screen.getByRole('combobox', { name: 'Model' })).toBeEnabled()
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(sent).toEqual([{ type: 'settings.patch', payload: { set: { theme: 'dark' } }, expect: { theme: 'system' } }])
  })

  it('T13.08 following the Machine link again refocuses Machine (BUG-076)', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/settings#machine']}>
        <Link to="/settings#machine">Claude CLI not found</Link>
        <Settings />
      </MemoryRouter>,
    )
    await screen.findByText('Claude CLI')
    const machineCard = document.getElementById('machine')!
    await waitFor(() => expect(machineCard).toHaveFocus())
    screen.getByRole('combobox', { name: 'Model' }).focus()
    expect(machineCard).not.toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'Claude CLI not found' }))
    await waitFor(() => expect(machineCard).toHaveFocus())
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('T12.01 a changed choice is sent expecting the old value, and the Saved caption shows by its heading', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'sonnet')
    expect(sent).toEqual([{ type: 'settings.patch', payload: { set: { assistantModel: 'sonnet' } }, expect: { assistantModel: 'opus' } }])
    const card = screen.getByRole('region', { name: 'Claude model' })
    await waitFor(() => expect(within(card).getByRole('status')).toHaveTextContent('Saved'))
  })

  it('T12.06 the cost line is plain text described-by the Model field, and no toast appears (AC 1, 4)', async () => {
    await renderPage()
    const line = await screen.findByText('Last 7 days: $1.84 across 212 calls · Assistant 31 · command bar 40 · calendar 141.')
    expect(line.tagName).toBe('P')
    expect(line).toHaveAttribute('id', 'model-cost')
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveAccessibleDescription(/^Used by the Weekly sync Assistant.* Last 7 days: [$]1[.]84 across 212 calls/)
    expect(toastStore.getState()).toEqual(initialQueue)
  })

  it('T12.06 no calls reads the no-calls text (AC 2); a single call is not plural', async () => {
    costs = { days: 7, totalCostUsd: 0, calls: 0, kinds: { assistant: 0, 'command-bar': 0, calendar: 0, conversation: 0 } }
    await renderPage()
    expect(await screen.findByText('No Claude calls in the last 7 days.')).toBeInTheDocument()
    cleanup()
    costs = { days: 7, totalCostUsd: 0.0042, calls: 1, kinds: { assistant: 0, 'command-bar': 0, calendar: 0, conversation: 1 } }
    await renderPage()
    expect(await screen.findByText('Last 7 days: $0.00 across 1 call · conversation 1.')).toBeInTheDocument()
  })

  it('T12.06 when the cost cannot be read the page shows no line and the Model field keeps its caption', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).startsWith('/api/claude/costs') ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(machine)))))
    await renderPage()
    expect(screen.queryByText(/Last 7 days|No Claude calls/)).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveAccessibleDescription('Used by the Weekly sync Assistant, the command bar and the calendar refresh.')
  })

  it('T12.01 CC_TERMINAL set: Terminal is disabled and says so (AC 3)', async () => {
    machine = report([cli, { ...terminal, setBy: 'CC_TERMINAL', reason: 'Set by CC_TERMINAL: Windows Terminal' }])
    await renderPage()
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Terminal' })).toBeDisabled())
    expect(screen.getByRole('combobox', { name: 'Terminal' })).toHaveAccessibleDescription('Set by CC_TERMINAL')
  })

  it('T12.01 the CLI banner shows only when the CLI is not found (AC 2)', async () => {
    machine = report([{ ...cli, state: 'not-found', reason: 'Not on PATH or in ~/.local/bin or ~/.claude/local' }, terminal])
    await renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Claude CLI not found.')
    expect(screen.getByText('Not on PATH or in ~/.local/bin or ~/.claude/local')).toBeInTheDocument()
  })

  it('T12.01 only projects that allow commands are listed, as links to their Context tab', async () => {
    await renderPage()
    expect(screen.getByRole('link', { name: 'Playground' })).toHaveAttribute('href', '/projects/p-1/context')
    expect(screen.queryByRole('link', { name: 'Quiet' })).toBeNull()
  })

  it('T12.01 no project allowing commands says so', async () => {
    projects = [plain]
    await renderPage()
    expect(screen.getByText('No project allows commands.')).toBeInTheDocument()
  })

  it.each(["settings file isn't valid JSON", "settings file isn't in the format Claude Code uses"])('T12.05 the Machine hooks row says the reason once: %s', async (reason) => {
    const hooks = { id: 'hooks', label: 'Claude Code hooks', state: 'cant-read', path: '', reason: `Can't install: ${reason}` } as const
    machine = report([cli, terminal, hooks])
    await renderPage()
    const row = (await screen.findAllByText('Claude Code hooks'))[0]!.closest('div')!
    expect(row).toHaveTextContent(`Can't install: ${reason}`)
    expect(row.textContent).not.toContain("Can't installCan't install")
    expect(row.textContent?.match(/Can't install/g)).toHaveLength(1)
  })

  it('T14.04 the data folder row shows the path and the note about the v1 copy', async () => {
    const note = 'Copied from C:/v1/data on Nov 18, 2026. That folder was not changed.'
    const data = { id: 'data', label: 'Command Center data', state: 'found', path: 'C:/app/data', reason: 'Set by CC_DATA', note } as const
    machine = report([cli, terminal, data])
    await renderPage()
    const row = (await screen.findAllByText('Command Center data'))[0]!.closest('div')!
    expect(row).toHaveTextContent('C:/app/data')
    expect(row).toHaveTextContent(note)
  })

  it('T12.01 no git, gh, branch or pull request setting appears (AC 5)', async () => {
    await renderPage()
    expect(document.body.textContent).not.toMatch(/\bgit\b|\bgh\b|branch|pull request/i)
  })
})
