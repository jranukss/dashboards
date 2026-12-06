import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { StartupBridge, StartupRetry } from '../../shared/bridge.ts'
import { StartupPage } from './StartupPage.tsx'
import { stateFromSearch } from './bridge.ts'
import { startupBody } from './copy.ts'

const logPath = 'C:/Users/Ñandú Pérez/AppData/Roaming/Command Center/data/logs/host.log'

function fakeBridge(over: Partial<StartupBridge> = {}, reason = 'it exited with code 1'): StartupBridge {
  return { info: vi.fn(async () => ({ reason, logPath })), retry: vi.fn(async (): Promise<StartupRetry> => ({ ok: true })), copyLogPath: vi.fn(async () => ({ ok: true as const })), ...over }
}

describe('StartupPage (T20.05)', () => {
  // jsdom has no matchMedia: the page follows the Windows colour scheme through it.
  let dark = false
  beforeEach(() => {
    dark = false
    delete document.documentElement.dataset.theme
    vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener: () => {}, removeEventListener: () => {} }))
  })
  afterEach(() => vi.unstubAllGlobals())

  test('each state renders its copy with the reason and the log path as text, one h1 in a main (AC 1, AC 4)', async () => {
    const cases = [
      ['cant-start', 'it exited with code 1', 'Command Center couldn’t start its background helper', `It exited with code 1. Details are in ${logPath}.`],
      ['keeps-stopping', 'It stopped 3 times in a minute, so Command Center stopped restarting it.', 'The background helper keeps stopping', `It stopped 3 times in a minute, so Command Center stopped restarting it. Details are in ${logPath}.`],
      ['cant-tell', 'it did not answer within 2 seconds (no answer)', 'Command Center can’t reach its background helper', `It did not answer within 2 seconds (no answer). Command Center didn’t start a second one, so nothing runs twice. Details are in ${logPath}.`],
    ] as const
    for (const [state, reason, title, body] of cases) {
      const { unmount } = render(<StartupPage initial={state} bridge={fakeBridge({}, reason)} />)
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      expect(screen.getAllByRole('heading')).toHaveLength(1)
      expect(screen.getByRole('main')).toBeInTheDocument()
      expect(screen.getByText(body)).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).toBeNull()
      unmount()
    }
  })

  test('Try again has focus on load, and Enter retries', async () => {
    const user = userEvent.setup()
    const bridge = fakeBridge()
    render(<StartupPage initial="cant-start" bridge={bridge} />)
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(again).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(bridge.retry).toHaveBeenCalledTimes(1)
  })

  test('Try again is busy while it runs and announces it; a failure shows the new reason and state and frees the button (AC 3)', async () => {
    const user = userEvent.setup()
    let answer: (result: StartupRetry) => void = () => {}
    const bridge = fakeBridge({ retry: vi.fn(() => new Promise<StartupRetry>((resolve) => (answer = resolve))) })
    render(<StartupPage initial="cant-start" bridge={bridge} />)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Starting the background helper again…')
    // Pressed again while busy: nothing more is asked.
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(bridge.retry).toHaveBeenCalledTimes(1)

    answer({ ok: false, state: 'cant-tell', reason: 'access denied' })
    expect(await screen.findByRole('heading', { name: 'Command Center can’t reach its background helper' })).toBeInTheDocument()
    expect(screen.getByText(/Access denied\. Command Center didn’t start a second one/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).not.toHaveAttribute('aria-busy')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  test('Try again that succeeds stays busy: the window loads the app and this page goes away', async () => {
    const user = userEvent.setup()
    render(<StartupPage initial="cant-start" bridge={fakeBridge()} />)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toHaveAttribute('aria-busy', 'true'))
  })

  test('Copy log path asks main to copy and says "Copied path" in a status region (AC 5)', async () => {
    const user = userEvent.setup()
    const bridge = fakeBridge()
    render(<StartupPage initial="cant-start" bridge={bridge} />)
    await user.click(await screen.findByRole('button', { name: 'Copy log path' }))
    expect(bridge.copyLogPath).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('status')).toHaveTextContent('Copied path')
  })

  test('a copy that fails says so and what to do instead (negative)', async () => {
    const user = userEvent.setup()
    render(<StartupPage initial="cant-start" bridge={fakeBridge({ copyLogPath: vi.fn(async () => Promise.reject(new Error('no'))) })} />)
    await user.click(await screen.findByRole('button', { name: 'Copy log path' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Couldn’t copy the path. Select it and copy it by hand.')
  })

  test('has no axe violations in each state, light and dark (AC 8)', async () => {
    for (const theme of ['light', 'dark']) {
      for (const state of ['cant-start', 'keeps-stopping', 'cant-tell'] as const) {
        dark = theme === 'dark'
        const { container, unmount } = render(<StartupPage initial={state} bridge={fakeBridge()} />)
        await screen.findByRole('heading', { level: 1 })
        expect(document.documentElement.dataset.theme).toBe(theme)
        expect(await axe(container)).toHaveNoViolations()
        unmount()
      }
    }
  })

  test('the body keeps a reason that ends in a full stop to one, and the state comes from the URL', () => {
    expect(startupBody('cant-start', 'the port is in use.', 'C:/x/host.log')).toBe('The port is in use. Details are in C:/x/host.log.')
    expect(stateFromSearch('?state=keeps-stopping')).toBe('keeps-stopping')
    expect(stateFromSearch('?state=cant-tell')).toBe('cant-tell')
    expect(stateFromSearch('?state=<script>')).toBe('cant-start')
    expect(stateFromSearch('')).toBe('cant-start')
  })
})
