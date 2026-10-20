import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useTheme, type ThemeSetting } from './theme'

/** A controllable stand-in for matchMedia('(prefers-color-scheme: dark)'); jsdom has none. */
function fakeColorScheme(dark: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    get matches() {
      return dark
    },
    addEventListener: (_: 'change', fn: () => void) => listeners.add(fn),
    removeEventListener: (_: 'change', fn: () => void) => listeners.delete(fn),
  }
  vi.stubGlobal('matchMedia', (query: string) => {
    expect(query).toBe('(prefers-color-scheme: dark)')
    return media
  })
  return {
    listeners,
    set(next: boolean) {
      dark = next
      act(() => listeners.forEach((fn) => fn()))
    },
  }
}

const theme = () => document.documentElement.dataset.theme

beforeEach(() => delete document.documentElement.dataset.theme)
afterEach(() => vi.unstubAllGlobals())

test('T03.01 System follows the colour scheme live, without a reload', () => {
  const scheme = fakeColorScheme(false)
  renderHook(() => useTheme('system'))
  expect(theme()).toBe('light')
  scheme.set(true)
  expect(theme()).toBe('dark')
  scheme.set(false)
  expect(theme()).toBe('light')
})

test('T03.01 Light stays light when the OS is dark (negative)', () => {
  const scheme = fakeColorScheme(true)
  renderHook(() => useTheme('light'))
  expect(theme()).toBe('light')
  scheme.set(true)
  expect(theme()).toBe('light')
  expect(scheme.listeners.size).toBe(0)
})

test('T03.01 Dark pins dark when the OS is light', () => {
  fakeColorScheme(false)
  renderHook(() => useTheme('dark'))
  expect(theme()).toBe('dark')
})

test('T03.01 switching from System to Light stops following the OS', () => {
  const scheme = fakeColorScheme(false)
  const { rerender } = renderHook(({ setting }: { setting: ThemeSetting }) => useTheme(setting), {
    initialProps: { setting: 'system' },
  })
  expect(scheme.listeners.size).toBe(1)
  rerender({ setting: 'light' })
  expect(scheme.listeners.size).toBe(0)
  scheme.set(true)
  expect(theme()).toBe('light')
})
