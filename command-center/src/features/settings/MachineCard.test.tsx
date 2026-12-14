import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostInfo } from '../../../shared/host.ts'
import type { MachineReport } from '../../../shared/machine.ts'
import { quitAndStopStore } from '../helper/quitAndStop.ts'
import { toastStore } from '../toasts/useToast.ts'
import { MachineCard } from './MachineCard.tsx'

const report: MachineReport = { rows: [{ id: 'claude-cli', label: 'Claude CLI', state: 'found', path: 'C:\\bin\\claude.exe', reason: 'On PATH' }], checkedAt: '2026-11-23T09:00:00Z' }
const started = new Date(2026, 10, 23, 9, 14).getTime()
let host: HostInfo | undefined
let hostCalls = 0

beforeEach(() => {
  host = { version: '1.0.0', pid: 4242, startedAt: started, logPath: 'C:\\Users\\juan\\data\\logs\\host.log', dataPath: 'C:\\Users\\juan\\data', activeSessions: 2, waitingSessions: 0 }
  hostCalls = 0
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/host') {
        hostCalls++
        return host ? new Response(JSON.stringify(host)) : new Response('{}', { status: 500 })
      }
      return new Response(JSON.stringify(report))
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const row = async () => (await screen.findByText('Background helper')).closest('div')!

describe('Machine card: the helper row (T20.02)', () => {
  it('reads the start time and the sessions working or waiting, then the process and the log path (AC 7)', async () => {
    render(<MachineCard report={report} />)
    const helper = await row()
    expect(helper).toHaveTextContent('Running since 09:14 · 2 Claude sessions working')
    expect(helper).toHaveTextContent('Process 4242 · Log: C:\\Users\\juan\\data\\logs\\host.log')
    expect(helper).toHaveTextContent('Keeps Claude working after you close Command Center. It stops by itself 10 minutes after the last Claude session finishes.')
  })

  it.each([
    [1, 'Running since 09:14 · 1 Claude session working'],
    [0, 'Running since 09:14 · no Claude sessions working'],
  ])('counts %i: %s', async (activeSessions, text) => {
    host = { ...host!, activeSessions }
    render(<MachineCard report={report} />)
    expect(await row()).toHaveTextContent(text)
  })

  it('Copy path puts the log path on the clipboard and toasts "Copied path"', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Copy path' }))
    expect(await navigator.clipboard.readText()).toBe('C:\\Users\\juan\\data\\logs\\host.log')
    expect(toastStore.getState().current).toMatchObject({ tone: 'success', text: 'Copied path' })
  })

  it('says so when the path cannot be copied, and never claims it did (negative)', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    const button = within(await row()).getByRole('button', { name: 'Copy path' })
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
    await user.click(button)
    expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't copy the path. Select it and copy it by hand." })
  })

  it('Check again reads the helper again, so a restart shows its new start time', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await row()
    host = { ...host!, pid: 9999, startedAt: new Date(2026, 10, 23, 11, 30).getTime(), activeSessions: 0 }
    await user.click(screen.getByRole('button', { name: 'Check again' }))
    await waitFor(() => expect(screen.getByText(/Running since 11:30/)).toBeInTheDocument())
    expect(hostCalls).toBe(2)
    expect(screen.getByText(/Process 9999/)).toBeInTheDocument()
  })

  it('shows the other rows and no helper row when the helper does not answer (negative)', async () => {
    host = undefined
    render(<MachineCard report={report} />)
    await screen.findByText('Claude CLI')
    await waitFor(() => expect(hostCalls).toBe(1))
    expect(screen.queryByText('Background helper')).toBeNull()
  })
})

describe('Machine card: hooks lines (T21.04)', () => {
  it('shows one hooks line per Claude home, each naming its account and its state', async () => {
    const rows: MachineReport['rows'] = [
      { id: 'hooks', label: 'Claude Code hooks · System default', account: 'system', state: 'found', path: 'C:/Claude/settings.json', reason: 'Installed' },
      { id: 'hooks', label: 'Claude Code hooks · Work', account: 'acc-work0001', state: 'found', path: 'C:/data/work/settings.json', reason: 'Installed' },
      { id: 'hooks', label: 'Claude Code hooks · Old', account: 'acc-old00001', state: 'not-installed', path: '', reason: 'Removed; Install hooks adds them back' },
    ]
    render(<MachineCard report={{ rows, checkedAt: report.checkedAt }} />)
    for (const [label, state] of [['System default', 'Installed'], ['Work', 'Installed'], ['Old', 'Not installed']]) {
      const line = (await screen.findByText(`Claude Code hooks · ${label}`)).closest('div')!
      expect(line).toHaveTextContent(state!)
    }
    expect(screen.getAllByText(/^Claude Code hooks · /)).toHaveLength(3)
  })
})

describe('Machine card: Stop background helper (T20.03)', () => {
  const restart = vi.fn(() => new Promise<undefined>(() => {}))
  beforeEach(() => {
    restart.mockClear()
    ;(window as unknown as { cc: unknown }).cc = { version: '1.0.0', platform: 'win32', helper: { restart, update: async () => ({ pending: false, sessions: 0 }), onUpdate: () => () => {}, takeRestarted: async () => null } }
  })
  afterEach(() => void delete (window as { cc?: unknown }).cc)

  it('has no such button in a browser, where nothing can restart a helper (negative)', async () => {
    delete (window as { cc?: unknown }).cc
    render(<MachineCard report={report} />)
    await row()
    expect(screen.queryByRole('button', { name: 'Stop background helper' })).toBeNull()
  })

  it('with sessions working it confirms in an alertdialog, focus on Cancel; Cancel stops nothing (AC 1, AC 2)', async () => {
    host = { ...host!, activeSessions: 2, waitingSessions: 0 }
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Stop background helper' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Stop the background helper?' })
    expect(dialog).toHaveAccessibleDescription('2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(restart).not.toHaveBeenCalled()
  })

  it('Stop helper restarts the helper and the button is busy meanwhile (AC 1)', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Stop background helper' }))
    await user.click(await screen.findByRole('button', { name: 'Stop helper' }))
    expect(restart).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Stop helper' })).toHaveAttribute('aria-busy', 'true')
  })

  it('names the requests that are waiting for an answer', async () => {
    host = { ...host!, activeSessions: 3, waitingSessions: 2 }
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Stop background helper' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/2 requests waiting for your answer are cancelled; Claude asks again when it continues[.]$/)
  })

  it('with nothing working or waiting there is no confirm and the helper restarts (AC 2a)', async () => {
    host = { ...host!, activeSessions: 0, waitingSessions: 0 }
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Stop background helper' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(restart).toHaveBeenCalledTimes(1))
  })

  it('reads the count again when the button is pressed, so the confirm never names a stale number', async () => {
    host = { ...host!, activeSessions: 2 }
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    const button = within(await row()).getByRole('button', { name: 'Stop background helper' })
    host = { ...host!, activeSessions: 4 }
    await user.click(button)
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/^4 Claude sessions stop now/)
  })
})

describe('Machine card: Quit and stop Claude (T20.06)', () => {
  const quitAndStop = vi.fn(async () => {})
  beforeEach(() => {
    quitAndStop.mockClear()
    quitAndStopStore.reset()
    ;(window as unknown as { cc: unknown }).cc = { version: '1.0.0', platform: 'win32', helper: { restart: async () => undefined, quitAndStop, cancelQuitAndStop: async () => {} } }
  })
  afterEach(() => void delete (window as { cc?: unknown }).cc)

  it('button order Stop background helper, Quit and stop Claude, Copy path, in Tab order too (AC 6)', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    const helper = await row()
    expect(within(helper).getAllByRole('button').map((b) => b.textContent)).toEqual(['Stop background helper', 'Quit and stop Claude', 'Copy path'])
    expect(within(helper).getByRole('button', { name: 'Quit and stop Claude' })).toHaveClass('cc-btn--secondary', 'cc-btn--sm')
    within(helper).getByRole('button', { name: 'Stop background helper' }).focus()
    await user.tab()
    expect(within(helper).getByRole('button', { name: 'Quit and stop Claude' })).toHaveFocus()
    await user.tab()
    expect(within(helper).getByRole('button', { name: 'Copy path' })).toHaveFocus()
  })

  it('has no such button in a browser (negative)', async () => {
    delete (window as { cc?: unknown }).cc
    render(<MachineCard report={report} />)
    await row()
    expect(screen.queryByRole('button', { name: 'Quit and stop Claude' })).toBeNull()
  })

  it('with sessions working it opens the one confirm and stops nothing yet', async () => {
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Quit and stop Claude' }))
    await waitFor(() => expect(quitAndStopStore.getState().open).toBe(true))
    expect(quitAndStop).not.toHaveBeenCalled()
  })

  it('with nothing working or waiting it still opens the confirm: Orca always asks (DQ-015)', async () => {
    host = { ...host!, activeSessions: 0, waitingSessions: 0 }
    const user = userEvent.setup()
    render(<MachineCard report={report} />)
    await user.click(within(await row()).getByRole('button', { name: 'Quit and stop Claude' }))
    expect(quitAndStopStore.getState().open).toBe(true)
    expect(quitAndStop).not.toHaveBeenCalled()
  })
})
