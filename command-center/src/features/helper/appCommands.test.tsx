import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppCommand } from '../../../shared/bridge.ts'
import { useAppCommands } from './appCommands.ts'
import { quitAndStopStore } from './quitAndStop.ts'

let send: ((command: AppCommand) => void) | undefined
/** Shows where the router is: the path, and the router state as JSON. */
function Probe() {
  useAppCommands()
  const { pathname, state } = useLocation()
  return <p data-testid="where">{`${pathname} ${JSON.stringify(state)}`}</p>
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  quitAndStopStore.reset()
  ;(window as unknown as { cc: unknown }).cc = { onCommand: (listener: (command: AppCommand) => void) => ((send = listener), () => (send = undefined)) }
  render(
    <MemoryRouter initialEntries={['/']}>
      <Probe />
    </MemoryRouter>,
  )
})
afterEach(() => {
  cleanup()
  delete (window as { cc?: unknown }).cc
})

describe('T20.10 useAppCommands', () => {
  it('open-session with the card focus shows the session with the Respond router state (AC 3)', () => {
    act(() => send!({ type: 'open-session', sessionId: 's 1', focus: 'card' }))
    expect(where()).toBe('/sessions/s%201 {"focus":"card"}')
  })

  it('open-session without a focus shows the session itself, with no router state', () => {
    act(() => send!({ type: 'open-session', sessionId: 's1' }))
    expect(where()).toBe('/sessions/s1 null')
  })

  it('the quit and stop commands still open the confirm and report a failure', () => {
    act(() => send!('confirm-quit-and-stop'))
    expect(quitAndStopStore.getState().open).toBe(true)
    expect(where()).toBe('/ null')
  })
})
