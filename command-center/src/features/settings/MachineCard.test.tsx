import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostInfo } from '../../../shared/host.ts'
import type { MachineReport } from '../../../shared/machine.ts'
import { toastStore } from '../toasts/useToast.ts'
import { MachineCard } from './MachineCard.tsx'

const report: MachineReport = { rows: [{ id: 'claude-cli', label: 'Claude CLI', state: 'found', path: 'C:\\bin\\claude.exe', reason: 'On PATH' }], checkedAt: '2026-11-23T09:00:00Z' }
const started = new Date(2026, 10, 23, 9, 14).getTime()
let host: HostInfo | undefined
let hostCalls = 0

beforeEach(() => {
  host = { version: '1.0.0', pid: 4242, startedAt: started, logPath: 'C:\\Users\\juan\\data\\logs\\host.log', dataPath: 'C:\\Users\\juan\\data', activeSessions: 2 }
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
