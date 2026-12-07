import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppCommand, HelperBridge } from '../../../shared/bridge.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import type { HostInfo } from '../../../shared/host.ts'
import { QuitAndStopHost } from './QuitAndStopHost.tsx'
import { askQuitAndStop, quitAndStopStore } from './quitAndStop.ts'

const cache = vi.hoisted(() => ({ sessions: [] as unknown[], loaded: true }))
vi.mock('../../data/cache.ts', () => ({ useSessions: () => cache.sessions, useLoaded: () => cache.loaded }))

const session = (id: string, state: ClaudeSession['state']) => ({ id, state }) as ClaudeSession

let host: HostInfo
let send: ((command: AppCommand) => void) | undefined
const bridge = {
  quitAndStop: vi.fn(async () => {}),
  cancelQuitAndStop: vi.fn(async () => {}),
}

beforeEach(() => {
  cache.sessions = [session('a', 'working'), session('b', 'waiting'), session('c', 'idle')]
  cache.loaded = true
  host = { version: '1', pid: 1, startedAt: 1, logPath: 'x', dataPath: 'y', activeSessions: 2, waitingSessions: 1 }
  send = undefined
  bridge.quitAndStop.mockReset().mockResolvedValue(undefined)
  bridge.cancelQuitAndStop.mockReset().mockResolvedValue(undefined)
  quitAndStopStore.reset()
  ;(window as unknown as { cc: unknown }).cc = {
    version: '1',
    platform: 'win32',
    helper: bridge as unknown as HelperBridge,
    onCommand: (listener: (command: AppCommand) => void) => ((send = listener), () => (send = undefined)),
  }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(host))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (window as { cc?: unknown }).cc
})

const inRouter = () => (
  <MemoryRouter>
    <QuitAndStopHost />
  </MemoryRouter>
)
const renderHost = () => render(inRouter())
const command = (name: AppCommand) => act(async () => send!(name))

describe('T20.06 QuitAndStopHost', () => {
  it('shows nothing until main asks, then the confirm with the live count: working and waiting both count (AC 2, AC 7)', async () => {
    renderHost()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await command('confirm-quit-and-stop')
    const dialog = screen.getByRole('alertdialog', { name: 'Quit and stop Claude?' })
    expect(dialog).toHaveAccessibleDescription(/^2 Claude sessions stop now, then Command Center quits\..* 1 request waiting for your answer is cancelled/)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('body follows the live count: a third session starting changes the body and the dialog stays (AC 4b)', async () => {
    const { rerender } = renderHost()
    await command('confirm-quit-and-stop')
    cache.sessions = [...cache.sessions, session('d', 'working')]
    rerender(inRouter())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^3 Claude sessions stop now/)
    // Everything finished: the dialog still stays, and says nothing is working.
    cache.sessions = []
    rerender(inRouter())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('No Claude sessions are working. Command Center quits and stops the background helper.')
  })

  it('once Stop and quit is pressed the body keeps what it said while the sessions stop, and after a failure (AC 4a)', async () => {
    const user = userEvent.setup()
    const { rerender } = renderHost()
    await command('confirm-quit-and-stop')
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    cache.sessions = [session('a', 'stopped'), session('b', 'stopped')]
    rerender(inRouter())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^2 Claude sessions stop now/)
    await command('quit-and-stop-failed')
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^2 Claude sessions stop now/)
    // A new confirm after Cancel counts again.
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await command('confirm-quit-and-stop')
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^No Claude sessions are working/)
  })

  it('shows nothing before the first state has arrived, so a 0 that means "not loaded" is never read (negative)', async () => {
    cache.loaded = false
    renderHost()
    await command('confirm-quit-and-stop')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('Stop and quit asks main, shows busy, and a failure brings the button back with C-HLP-29; trying again asks again (AC 4a)', async () => {
    const user = userEvent.setup()
    renderHost()
    await command('confirm-quit-and-stop')
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    expect(bridge.quitAndStop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Stop and quit' })).toHaveAttribute('aria-busy', 'true')
    // A second click while busy is ignored.
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    expect(bridge.quitAndStop).toHaveBeenCalledTimes(1)

    await command('quit-and-stop-failed')
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't stop everything. Try again.")
    expect(screen.getByRole('button', { name: 'Stop and quit' })).not.toHaveAttribute('aria-busy')
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    expect(bridge.quitAndStop).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('Cancel after a failure tells main, so its crash watcher resumes; a Cancel before any attempt tells it nothing', async () => {
    const user = userEvent.setup()
    renderHost()
    await command('confirm-quit-and-stop')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(bridge.cancelQuitAndStop).not.toHaveBeenCalled()

    await command('confirm-quit-and-stop')
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    await command('quit-and-stop-failed')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(bridge.cancelQuitAndStop).toHaveBeenCalledTimes(1)
  })

  it('a failure with no confirm open (an idle quit that failed) opens it with the error', async () => {
    renderHost()
    await command('quit-and-stop-failed')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't stop everything. Try again.")
  })

  it('a second confirm command while the dialog is busy changes nothing', async () => {
    const user = userEvent.setup()
    renderHost()
    await command('confirm-quit-and-stop')
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    await command('confirm-quit-and-stop')
    expect(screen.getByRole('button', { name: 'Stop and quit' })).toHaveAttribute('aria-busy', 'true')
  })
})

describe('T20.06 askQuitAndStop (the Settings button)', () => {
  it('opens the confirm and stops nothing yet (AC 2)', () => {
    askQuitAndStop()
    expect(quitAndStopStore.getState()).toMatchObject({ open: true, busy: false, failed: false })
    expect(bridge.quitAndStop).not.toHaveBeenCalled()
  })

  it('with nothing working it still asks, with the idle body, and Stop and quit then quits (DQ-015)', async () => {
    cache.sessions = []
    const user = userEvent.setup()
    renderHost()
    act(() => askQuitAndStop())
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('No Claude sessions are working. Command Center quits and stops the background helper.')
    expect(bridge.quitAndStop).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Stop and quit' }))
    expect(bridge.quitAndStop).toHaveBeenCalledTimes(1)
  })

  it('in a browser, where there is no app to quit, it does nothing (negative)', () => {
    delete (window as { cc?: unknown }).cc
    askQuitAndStop()
    expect(quitAndStopStore.getState().open).toBe(false)
  })
})
