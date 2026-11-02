import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { PULSE_MS, useLiveChange } from './useLiveChange.ts'
import type { LiveChangeReading } from './useLiveChange.ts'

type Readings = Record<string, LiveChangeReading>

function Probe({ scope = 'p-1', readings }: { scope?: string; readings: Readings | undefined }) {
  const pulsing = useLiveChange(scope, readings)
  return <p data-testid="pulsing">{[...pulsing].sort().join(',')}</p>
}

const pulsing = () => screen.getByTestId('pulsing').textContent

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
afterEach(() => void vi.useRealTimers())

test('T07.08 a dot that is already live on the first render does not pulse (AC 1)', () => {
  render(<Probe readings={{ a: { state: 'waiting' }, b: { state: 'none' } }} />)
  expect(pulsing()).toBe('')
})

test('T07.08 a state that changes to a live one while mounted pulses, then stops after 5 s (AC 2)', () => {
  const { rerender } = render(<Probe readings={{ a: { state: 'working' }, b: { state: 'none' } }} />)
  rerender(<Probe readings={{ a: { state: 'waiting' }, b: { state: 'none' } }} />)
  expect(pulsing()).toBe('a')
  rerender(<Probe readings={{ a: { state: 'waiting' }, b: { state: 'working' } }} />)
  expect(pulsing()).toBe('a,b')
  act(() => void vi.advanceTimersByTime(PULSE_MS))
  expect(pulsing()).toBe('')
})

test('T07.08 a state that ends, or stays the same, does not pulse', () => {
  const { rerender } = render(<Probe readings={{ a: { state: 'waiting' } }} />)
  rerender(<Probe readings={{ a: { state: 'waiting' } }} />)
  rerender(<Probe readings={{ a: { state: 'none' } }} />)
  expect(pulsing()).toBe('')
})

test('T07.08 what the connection told (seeded) is adopted without a pulse, and a later change pulses', () => {
  const { rerender } = render(<Probe readings={{ a: { state: 'none' } }} />)
  rerender(<Probe readings={{ a: { state: 'working', seeded: true } }} />)
  expect(pulsing()).toBe('')
  rerender(<Probe readings={{ a: { state: 'waiting' } }} />)
  expect(pulsing()).toBe('a')
})

test('T07.08 nothing pulses for what arrives with the data, nor after the scope (page) changes', () => {
  const { rerender } = render(<Probe readings={undefined} />)
  rerender(<Probe readings={{ a: { state: 'waiting' } }} />)
  expect(pulsing()).toBe('')
  rerender(<Probe scope="p-2" readings={{ a: { state: 'none' }, c: { state: 'working' } }} />)
  expect(pulsing()).toBe('')
  rerender(<Probe scope="p-2" readings={{ a: { state: 'none' }, c: { state: 'waiting' } }} />)
  expect(pulsing()).toBe('c')
})

test('T07.08 a pulse started in one scope is gone in the next', () => {
  const { rerender } = render(<Probe readings={{ a: { state: 'none' } }} />)
  rerender(<Probe readings={{ a: { state: 'working' } }} />)
  expect(pulsing()).toBe('a')
  rerender(<Probe scope="p-2" readings={{ a: { state: 'working' } }} />)
  expect(pulsing()).toBe('')
})
