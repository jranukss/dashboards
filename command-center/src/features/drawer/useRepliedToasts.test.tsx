import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cache } from '../../data/cache.ts'
import { toastStore } from '../toasts/useToast.ts'
import { useRepliedToasts } from './useRepliedToasts.ts'

let reply: ((message: Record<string, unknown>) => void) | undefined
beforeEach(() => {
  toastStore.reset()
  vi.spyOn(cache, 'onReplied').mockImplementation((listener) => {
    reply = listener
    return () => {}
  })
  vi.spyOn(cache, 'task').mockImplementation((id) => (id === 't-kevin' ? ({ id, title: 'Give Kevin feedback' } as never) : undefined))
})
afterEach(() => vi.restoreAllMocks())

const mount = (url: string) => renderHook(() => useRepliedToasts(), { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter> })

it('T08.02 a reply with the drawer closed shows a toast with Open', () => {
  mount('/general')
  act(() => reply!({ taskId: 't-kevin', at: 1 }))
  const toast = toastStore.getState().current
  expect(toast?.text).toBe('Claude replied about “Give Kevin feedback”')
  expect(toast?.action?.label).toBe('Open')
})

it('T08.02 no toast when the drawer of that task is open, or the task is unknown (negative)', () => {
  mount('/general?task=t-kevin')
  act(() => reply!({ taskId: 't-kevin', at: 1 }))
  act(() => reply!({ taskId: 't-ghost', at: 1 }))
  expect(toastStore.getState().current).toBeNull()
})
