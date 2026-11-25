import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HelperBridge, HelperUpdate } from '../../../shared/bridge.ts'
import type { HostInfo } from '../../../shared/host.ts'
import { toastStore } from '../toasts/useToast.ts'
import { restartedLine, stopsLine, updateLine } from './copy.ts'
import { UpdateBanner } from './UpdateBanner.tsx'
import { useRestartedToast } from './useRestartedToast.ts'

describe('T20.03 the words', () => {
  it('C-HLP-7 counts the sessions and the requests waiting', () => {
    expect(stopsLine(2, 0)).toBe('2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.')
    expect(stopsLine(1, 0)).toBe('1 Claude session stops now. Their conversations are kept, and each one continues when you send it a message.')
    expect(stopsLine(3, 1)).toBe('3 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message. 1 request waiting for your answer is cancelled; Claude asks again when it continues.')
    expect(stopsLine(3, 2)).toContain('2 requests waiting for your answer are cancelled; Claude asks again when it continues.')
  })

  it('C-HLP-9 says how many were stopped, and nothing about none', () => {
    expect(restartedLine(2)).toBe('Background helper restarted. 2 Claude sessions were stopped.')
    expect(restartedLine(1)).toBe('Background helper restarted. 1 Claude session was stopped.')
    expect(restartedLine(0)).toBe('Background helper restarted.')
  })

  it('C-HLP-16 says how many sessions still work on the old version', () => {
    expect(updateLine(2)).toBe('Command Center was updated. Restart the background helper to finish; Claude is still working in 2 sessions on the old version.')
    expect(updateLine(1)).toContain('in 1 session on the old version.')
    expect(updateLine(0)).toBe('Command Center was updated. Restart the background helper to finish.')
  })
})

/** The preload's helper bridge, driven by the test. */
function installBridge(first: HelperUpdate) {
  const listeners = new Set<(update: HelperUpdate) => void>()
  const bridge: HelperBridge = {
    restart: vi.fn(() => new Promise<undefined>(() => {})),
    update: vi.fn(async () => first),
    onUpdate: vi.fn((listener) => (listeners.add(listener), () => void listeners.delete(listener))),
    takeRestarted: vi.fn(async () => null),
    quitAndStop: vi.fn(async () => {}),
    cancelQuitAndStop: vi.fn(async () => {}),
  }
  ;(window as unknown as { cc: unknown }).cc = { version: '1.0.0', platform: 'win32', helper: bridge }
  return { bridge, emit: (update: HelperUpdate) => act(() => listeners.forEach((l) => l(update))) }
}

let host: HostInfo
beforeEach(() => {
  host = { version: '1.0.0', pid: 1, startedAt: 1, logPath: 'C:/l', dataPath: 'C:/d', activeSessions: 2, waitingSessions: 0 }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(host))))
  toastStore.reset()
})
afterEach(() => {
  cleanup()
  delete (window as { cc?: unknown }).cc
  vi.unstubAllGlobals()
})

describe('T20.03 UpdateBanner (AC 4)', () => {
  it('shows nothing in a browser, and nothing while the helper is current (negative)', async () => {
    const { unmount } = render(<UpdateBanner />)
    expect(screen.queryByRole('status')).toBeNull()
    unmount()
    installBridge({ pending: false, sessions: 0 })
    render(<UpdateBanner />)
    await act(async () => {})
    expect(screen.queryByText(/Command Center was updated/)).toBeNull()
  })

  it('shows C-HLP-16 with Restart now and no Close, and goes away when the flag drops', async () => {
    const { emit } = installBridge({ pending: true, sessions: 2 })
    render(<UpdateBanner />)
    const banner = await screen.findByRole('status')
    expect(banner).toHaveTextContent('Command Center was updated. Restart the background helper to finish; Claude is still working in 2 sessions on the old version.')
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    await emit({ pending: true, sessions: 1 })
    expect(banner).toHaveTextContent('in 1 session on the old version')
    await emit({ pending: false, sessions: 0 })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('Restart now with sessions working opens its own confirm, focus on Cancel; Cancel restarts nothing (negative)', async () => {
    const { bridge } = installBridge({ pending: true, sessions: 2 })
    const user = userEvent.setup()
    render(<UpdateBanner />)
    await user.click(await screen.findByRole('button', { name: 'Restart now' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Restart the background helper?' })
    expect(dialog).toHaveAccessibleDescription('2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(bridge.restart).not.toHaveBeenCalled()
  })

  it('Restart helper restarts, the button is busy meanwhile, and requests waiting are named', async () => {
    host = { ...host, activeSessions: 3, waitingSessions: 1 }
    const { bridge } = installBridge({ pending: true, sessions: 3 })
    const user = userEvent.setup()
    render(<UpdateBanner />)
    await user.click(await screen.findByRole('button', { name: 'Restart now' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/1 request waiting for your answer is cancelled; Claude asks again when it continues\.$/)
    await user.click(screen.getByRole('button', { name: 'Restart helper' }))
    expect(bridge.restart).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Restart helper' })).toHaveAttribute('aria-busy', 'true')
  })

  it('with nothing working it restarts at once, no confirm', async () => {
    host = { ...host, activeSessions: 0 }
    const { bridge } = installBridge({ pending: true, sessions: 2 })
    const user = userEvent.setup()
    render(<UpdateBanner />)
    await user.click(await screen.findByRole('button', { name: 'Restart now' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(bridge.restart).toHaveBeenCalledTimes(1)
  })

  it('a second click before the first has answered is ignored: busy from the first click, one restart (QAT20.03-01)', async () => {
    host = { ...host, activeSessions: 0 }
    const { bridge } = installBridge({ pending: true, sessions: 2 })
    render(<UpdateBanner />)
    const button = await screen.findByRole('button', { name: 'Restart now' })
    await act(async () => {
      fireEvent.click(button)
      fireEvent.click(button)
    })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
    expect(bridge.restart).toHaveBeenCalledTimes(1)
  })

  it('a restart that failed says nothing wrong and frees the button', async () => {
    host = { ...host, activeSessions: 0 }
    const { bridge } = installBridge({ pending: true, sessions: 0 })
    vi.mocked(bridge.restart).mockResolvedValueOnce({ ok: false, error: 'the helper did not stop' })
    const user = userEvent.setup()
    render(<UpdateBanner />)
    await user.click(await screen.findByRole('button', { name: 'Restart now' }))
    expect(screen.getByRole('button', { name: 'Restart now' })).not.toHaveAttribute('aria-busy')
    expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't restart the background helper: the helper did not stop." })
  })
})

describe('T20.03 useRestartedToast (AC 1)', () => {
  function Probe() {
    useRestartedToast()
    return null
  }

  it('toasts C-HLP-9 once on the page that loads after a restart the page asked for', async () => {
    const { bridge } = installBridge({ pending: false, sessions: 0 })
    vi.mocked(bridge.takeRestarted).mockResolvedValueOnce({ stopped: 2 })
    render(<Probe />)
    await act(async () => {})
    expect(toastStore.getState().current).toMatchObject({ tone: 'success', text: 'Background helper restarted. 2 Claude sessions were stopped.' })
  })

  it('says nothing on an ordinary load, or in a browser (negative)', async () => {
    render(<Probe />)
    await act(async () => {})
    expect(toastStore.getState().current).toBeNull()
    installBridge({ pending: false, sessions: 0 })
    render(<Probe />)
    await act(async () => {})
    expect(toastStore.getState().current).toBeNull()
  })
})
