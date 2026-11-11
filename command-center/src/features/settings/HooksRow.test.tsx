import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HooksRecord } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { HooksRow } from './HooksRow.tsx'

let canSave = true
let record: HooksRecord | undefined
const calls: string[] = []
const SETTINGS = 'C:/Users/juan/.claude/settings.json'

vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))
vi.mock('../../data/cache.ts', () => ({ useFields: () => ({ meta: { hooks: record } }) }))

beforeEach(() => {
  canSave = true
  record = { state: 'installed', at: 1, path: SETTINGS }
  calls.length = 0
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url)
      return new Response(JSON.stringify(url.startsWith('/api/hooks/') ? { record: { state: 'removed', at: 2, path: SETTINGS } } : { rows: [], checkedAt: '' }))
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const hooksCalls = () => calls.filter((url) => url.startsWith('/api/hooks/'))

describe('HooksRow', () => {
  it.each(['Remove hooks', 'Install hooks'])('T12.05 saving controls are disabled with the reason while the server is unreachable: %s', async (name) => {
    const user = userEvent.setup()
    record = name === 'Remove hooks' ? record : { state: 'removed', at: 1 }
    canSave = false
    render(<HooksRow />)
    const button = screen.getByRole('button', { name })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(button).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(button)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(hooksCalls()).toEqual([])

    canSave = true
    cleanup()
    render(<HooksRow />)
    expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(screen.getByRole('button', { name })).not.toHaveAttribute('title')
  })

  it('T12.05 the Remove hooks dialog confirms, sends the removal and says so in a toast', async () => {
    const user = userEvent.setup()
    render(<HooksRow />)
    await user.click(screen.getByRole('button', { name: 'Remove hooks' }))
    const dialog = screen.getByRole('dialog', { name: "Remove Command Center's hooks?" })
    expect(dialog).toHaveAccessibleDescription('Your own hooks stay. Tasks then update every 3 seconds.')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(hooksCalls()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Remove hooks' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove hooks' }))
    await waitFor(() => expect(hooksCalls()).toEqual(['/api/hooks/remove']))
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ text: "Removed Command Center's hooks" }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('T12.05 a removal that fails says why in a warning toast', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ record: { state: 'failed', at: 2, reason: "settings file isn't valid JSON" } }))))
    const user = userEvent.setup()
    render(<HooksRow />)
    await user.click(screen.getByRole('button', { name: 'Remove hooks' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove hooks' }))
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't remove the hooks: settings file isn't valid JSON" }))
  })

  it('T12.05 the no-events line shows only with noEventsSince, and nothing claims every session is watched', () => {
    const since = new Date(2026, 10, 9, 14, 32).getTime()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 9, 18, 0) })
    record = { state: 'installed', at: 1, path: SETTINGS, noEventsSince: since }
    const { unmount } = render(<HooksRow />)
    expect(screen.getByTestId('hooks-state')).toHaveTextContent('Installed, but no events received since 14:32')
    unmount()

    record = { state: 'installed', at: 1, path: SETTINGS }
    render(<HooksRow />)
    expect(screen.getByTestId('hooks-state')).toHaveTextContent(`Installed in ${SETTINGS} · tasks update the moment Claude starts, stops or asks.`)
    expect(document.body.textContent).not.toMatch(/no events received|every (claude )?session|all (claude )?sessions/i)
    vi.useRealTimers()
  })

  it('T12.05 each state names its reason: invalid JSON, wrong shape, no Claude home, removed', () => {
    const states: [HooksRecord, string][] = [
      [{ state: 'failed', at: 1, reason: "settings file isn't valid JSON" }, "Can't install: settings file isn't valid JSON"],
      [{ state: 'failed', at: 1, reason: "settings file isn't in the format Claude Code uses" }, "Can't install: settings file isn't in the format Claude Code uses"],
      [{ state: 'failed', at: 1, reason: 'Claude CLI home not found' }, 'Not installed: Claude CLI home not found'],
      [{ state: 'removed', at: 1 }, 'Not installed · Tasks update every 3 seconds.'],
    ]
    for (const [rec, text] of states) {
      record = rec
      const { unmount } = render(<HooksRow />)
      expect(screen.getByTestId('hooks-state')).toHaveTextContent(text)
      expect(screen.getByRole('button', { name: 'Install hooks' })).toBeInTheDocument()
      expect(document.body.textContent).not.toMatch(/isn't valid JSON.*format Claude Code uses/)
      unmount()
    }
  })
})
