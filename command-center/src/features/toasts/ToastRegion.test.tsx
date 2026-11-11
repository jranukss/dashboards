import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../../tests/store-builders.ts'
import { cache } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { TextArea } from '../../ds/atoms/TextArea'
import { ToastRegion } from './ToastRegion.tsx'
import { NEWER_DATA, UNDO_REFUSED, questionCount, toast, toastStore } from './useToast.ts'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

/** A fake server: commands answer `status`; the state answers an empty store. */
let status = 200
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => {
    if (url === '/api/state') return new Response(JSON.stringify({ store: store([], []), rev: 1 }))
    return new Response(JSON.stringify(status === 409 ? { current: [] } : status === 400 ? { error: 'No such pending delete.' } : {}), { status })
  }),
)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  status = 200
  canSave = true
})

afterEach(() => {
  act(() => toastStore.reset())
  cache.stop()
  vi.useRealTimers()
})

const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const ctrlZ = (target: Element = document.body) => fireEvent.keyDown(target, { key: 'z', ctrlKey: true })
const undoToast = (run = vi.fn()) => act(() => toast({ tone: 'success', text: 'Deleted Fix login copy', action: { label: 'Undo', run } }))

describe('T04.02 ToastRegion', () => {
  it('AC 1: "Copied path" closes after 5 s, and not while hovered or focused', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Copied path' }))
    expect(screen.getByRole('status')).toHaveTextContent('Copied path')
    await tick(4900)
    expect(screen.getByRole('status')).toBeInTheDocument()
    await tick(200)
    expect(screen.queryByRole('status')).toBeNull()

    act(() => toast({ tone: 'success', text: 'Copied path' }))
    fireEvent.mouseEnter(screen.getByRole('status'))
    await tick(60_000)
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.mouseLeave(screen.getByRole('status'))
    await tick(5100)
    expect(screen.queryByRole('status')).toBeNull()

    act(() => toast({ tone: 'success', text: 'Copied path' }))
    fireEvent.focus(screen.getByRole('button', { name: 'Close' }))
    await tick(60_000)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('holds the time left while paused', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Copied path' }))
    await tick(3000)
    fireEvent.mouseEnter(screen.getByRole('status'))
    await tick(10_000)
    fireEvent.mouseLeave(screen.getByRole('status'))
    await tick(1900)
    expect(screen.getByRole('status')).toBeInTheDocument()
    await tick(200)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('a replaced toast leaves no timer behind that closes its successor', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'First' }))
    await tick(4000)
    act(() => toast({ tone: 'success', text: 'Second' }))
    await tick(2000)
    expect(screen.getByRole('status')).toHaveTextContent('Second')
    await tick(3100)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('AC 2: an Undo toast stays however long; Ctrl+Z outside a text field runs Undo once and closes it', async () => {
    const run = vi.fn()
    render(<ToastRegion />)
    undoToast(run)
    await tick(10 * 60_000)
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Fix login copy')
    expect(screen.getByText('Ctrl Z')).toBeInTheDocument()
    ctrlZ()
    expect(run).toHaveBeenCalledOnce()
    expect(screen.queryByRole('status')).toBeNull()
    ctrlZ()
    expect(run).toHaveBeenCalledOnce()
  })

  it('T13.02 AC 5: a toast with any action sets no timer and stays until closed or used, hovered or not (WCAG 2.2.1)', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Task added', action: { label: 'View', run: vi.fn() } }))
    expect(vi.getTimerCount()).toBe(0)
    const shown = screen.getByRole('status')
    fireEvent.mouseEnter(shown.parentElement!)
    fireEvent.mouseLeave(shown.parentElement!)
    await tick(60 * 60_000)
    expect(screen.getByRole('status')).toHaveTextContent('Task added')
    expect(vi.getTimerCount()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('T13.02 AC 5 (negative): the same toast without an action does set the 5 s timer', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Copied path' }))
    expect(vi.getTimerCount()).toBe(1)
    await tick(5_000)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('AC 3: Ctrl+Z inside a TextArea is left to the browser and the Undo toast stays', () => {
    const run = vi.fn()
    render(
      <>
        <TextArea aria-label="Details" />
        <ToastRegion />
      </>,
    )
    undoToast(run)
    ctrlZ(screen.getByLabelText('Details'))
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('Ctrl+Z is ignored in an input and a contenteditable, and does nothing without an Undo toast', () => {
    const run = vi.fn()
    render(
      <>
        <input aria-label="Title" />
        <div contentEditable suppressContentEditableWarning data-testid="editable" />
        <ToastRegion />
      </>,
    )
    ctrlZ()
    act(() => toast({ tone: 'success', text: 'Saved CLAUDE.md' }))
    ctrlZ()
    expect(screen.getByRole('status')).toBeInTheDocument()
    undoToast(run)
    ctrlZ(screen.getByLabelText('Title'))
    // jsdom does not implement isContentEditable.
    const editable = screen.getByTestId('editable')
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    ctrlZ(editable)
    expect(run).not.toHaveBeenCalled()
  })

  it('warnings are alerts, the rest status; focus never moves into a toast', () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'warning', text: 'Careful' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Careful')
    act(() => toast({ tone: 'info', text: 'FYI' }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(document.body).toHaveFocus()
  })

  it('AC 4 and 5: the question toast steps aside for a toast and waits behind an Undo', () => {
    const respond = vi.fn()
    render(<ToastRegion />)
    act(() => questionCount({ count: 1, project: 'Dashboards', respond }))
    expect(screen.getByRole('alert')).toHaveTextContent('Claude needs an answer in Dashboards')
    undoToast()
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => questionCount({ count: 2, project: 'Dashboards', respond }))
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Fix login copy')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Claude needs answers in 2 tasks')
    fireEvent.click(screen.getByRole('button', { name: 'Respond' }))
    expect(respond).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('moves to the left of the drawer while it is open', () => {
    const { container, rerender } = render(<ToastRegion />)
    expect(container.querySelector('.cc-toast-region--drawer')).toBeNull()
    rerender(<ToastRegion drawerOpen />)
    expect(container.querySelector('.cc-toast-region--drawer')).not.toBeNull()
  })

  it('AC 6: a 409 on any command shows one info toast "Loaded newer data saved in another tab"', async () => {
    status = 409
    render(<ToastRegion />)
    await act(async () => {
      await send({ type: 'meta.setLastProject', payload: { projectId: null } })
      await send({ type: 'meta.setLastProject', payload: { projectId: null } })
    })
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent(NEWER_DATA)
  })

  for (const refusal of [409, 400]) {
    it(`AC 7: Undo refused by the server (${refusal}) shows the explanation and nothing reappears`, async () => {
      render(<ToastRegion />)
      act(() => toast({ tone: 'success', text: 'Deleted Playground', action: { label: 'Undo', run: () => send({ type: 'project.undoDelete', payload: { id: 'pd-1' } }) } }))
      status = refusal
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      await tick(0)
      expect(screen.getAllByRole('status')).toHaveLength(1)
      expect(screen.getByRole('status')).toHaveTextContent(UNDO_REFUSED)
      expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
      await tick(5100)
      expect(screen.queryByRole('status')).toBeNull()
    })
  }

  it('an Undo the server accepted shows no explanation', async () => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Deleted Playground', action: { label: 'Undo', run: () => send({ type: 'project.undoDelete', payload: { id: 'pd-1' } }) } }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await tick(0)
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('T04.02 focus after a toast leaves (QA04.02-01)', () => {
  // user-event waits on real timers; the one test that needs the 5 s timer fakes them itself.
  beforeEach(() => vi.useRealTimers())
  const user = () => userEvent.setup({ delay: null })
  const withOpener = (extra?: React.ReactNode) =>
    render(
      <>
        <main id="cc-main" tabIndex={-1}>
          <input aria-label="Field" />
          {extra}
          <button>Opener</button>
        </main>
        <ToastRegion />
      </>,
    )
  const opener = () => screen.getByRole('button', { name: 'Opener' })
  const viewToast = (run: () => void = vi.fn()) => act(() => toast({ tone: 'success', text: 'Task added', action: { label: 'View', run } }))

  for (const [name, key] of [['Enter', '{Enter}'], ['Space', ' ']] as const) {
    it(`focus returns to the opener after Close (${name})`, async () => {
      const u = user()
      withOpener()
      opener().focus()
      viewToast()
      await u.tab()
      await u.tab()
      expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
      await u.keyboard(key)
      expect(screen.queryByRole('status')).toBeNull()
      expect(opener()).toHaveFocus()
    })
  }

  it('focus returns to the opener after an action that does not move focus', async () => {
    const u = user()
    withOpener()
    opener().focus()
    const run = vi.fn()
    undoToast(run)
    await u.tab()
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus()
    await u.keyboard('{Enter}')
    expect(run).toHaveBeenCalled()
    expect(opener()).toHaveFocus()
  })

  it('focus falls back to main#cc-main when the opener is gone', async () => {
    const u = user()
    const { rerender } = render(
      <>
        <main id="cc-main" tabIndex={-1}><button>Opener</button></main>
        <ToastRegion />
      </>,
    )
    opener().focus()
    viewToast()
    await u.tab()
    await u.tab()
    rerender(
      <>
        <main id="cc-main" tabIndex={-1} />
        <ToastRegion />
      </>,
    )
    await u.keyboard('{Enter}')
    expect(document.getElementById('cc-main')).toHaveFocus()
  })

  it('focus falls back to main#cc-main when the opener is disabled', async () => {
    const u = user()
    withOpener()
    opener().focus()
    viewToast()
    await u.tab()
    await u.tab()
    opener().setAttribute('disabled', '')
    await u.keyboard('{Enter}')
    expect(document.getElementById('cc-main')).toHaveFocus()
  })

  it('replacement while focused returns focus to the opener, not the new toast', async () => {
    const u = user()
    withOpener()
    opener().focus()
    viewToast()
    await u.tab()
    await u.tab()
    await act(async () => toast({ tone: 'success', text: 'Copied path' }))
    expect(screen.getByRole('status')).toHaveTextContent('Copied path')
    expect(opener()).toHaveFocus()
  })

  it('no focus move when focus is outside the region', async () => {
    withOpener()
    const field = screen.getByRole('textbox', { name: 'Field' })
    field.focus()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    act(() => toast({ tone: 'success', text: 'Copied path' }))
    await tick(5100)
    expect(screen.queryByRole('status')).toBeNull()
    expect(field).toHaveFocus()

    const run = vi.fn()
    undoToast(run)
    act(() => toast({ tone: 'success', text: 'Copied path' }))
    expect(field).toHaveFocus()

    ;(document.activeElement as HTMLElement).blur()
    undoToast(run)
    ctrlZ()
    expect(run).toHaveBeenCalled()
    expect(document.body).toHaveFocus()
  })

  it('focus stays on Undo when it becomes unavailable, which keeps its place and describes why', async () => {
    const u = user()
    const { rerender } = render(<><button>Opener</button><ToastRegion /></>)
    screen.getByRole('button', { name: 'Opener' }).focus()
    undoToast()
    await u.tab()
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus()
    canSave = false
    rerender(<><button>Opener</button><ToastRegion /></>)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
  })

  it('an action that focuses another element keeps that focus', async () => {
    const u = user()
    const other = <button>Elsewhere</button>
    withOpener(other)
    opener().focus()
    viewToast(() => screen.getByRole('button', { name: 'Elsewhere' }).focus())
    await u.tab()
    await u.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus()
  })
})

describe('T04.05 saving actions wait for the server', () => {
  it('Ctrl+Z sends nothing while useCanSave is false', () => {
    canSave = false
    const run = vi.fn()
    render(<ToastRegion />)
    undoToast(run)
    ctrlZ()
    expect(run).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Fix login copy')
  })

  it('Ctrl+Z works again once useCanSave is true', () => {
    canSave = false
    const run = vi.fn()
    const { rerender } = render(<ToastRegion />)
    undoToast(run)
    canSave = true
    rerender(<ToastRegion drawerOpen />)
    ctrlZ()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('Undo is disabled with the reason while useCanSave is false, enabled again when true', () => {
    canSave = false
    const run = vi.fn()
    const { rerender } = render(<ToastRegion />)
    undoToast(run)
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo).toHaveAttribute('aria-disabled', 'true')
    expect(undo).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(undo).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    canSave = true
    rerender(<ToastRegion drawerOpen />)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Undo' })).not.toHaveAttribute('title')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('View stays enabled while unreachable', () => {
    canSave = false
    const run = vi.fn()
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Task added', action: { label: 'View', run } }))
    const view = screen.getByRole('button', { name: 'View' })
    expect(view).toBeEnabled()
    expect(view).not.toHaveAttribute('title')
    fireEvent.click(view)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('a disabled Undo toast stays open and Close works', async () => {
    canSave = false
    render(<ToastRegion />)
    undoToast()
    await tick(60_000)
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Fix login copy')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('T06.05 a toast that goes away unused says so', () => {
  const withDismiss = (onDismiss = vi.fn(), run = vi.fn()) => {
    render(<ToastRegion />)
    act(() => toast({ tone: 'success', text: 'Deleted Fix login copy', action: { label: 'Undo', run }, onDismiss }))
    return { onDismiss, run }
  }

  it('T06.05 closing the toast runs onDismiss once', () => {
    const { onDismiss } = withDismiss()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('T06.05 another toast replacing it runs onDismiss once', () => {
    const { onDismiss } = withDismiss()
    act(() => toast({ tone: 'info', text: 'Something else' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('T06.05 using the action by button does not run onDismiss', () => {
    const { onDismiss, run } = withDismiss()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(run).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('T06.05 using the action with Ctrl+Z does not run onDismiss', () => {
    const { onDismiss, run } = withDismiss()
    ctrlZ()
    expect(run).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('T06.05 a toast closed by hand whose timer would also fire runs onDismiss once', async () => {
    render(<ToastRegion />)
    const onDismiss = vi.fn()
    act(() => toast({ tone: 'info', text: 'Timed', onDismiss }))
    await tick(2000)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await tick(5000)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('T06.05 a toast that closes by its timer runs onDismiss', async () => {
    render(<ToastRegion />)
    const onDismiss = vi.fn()
    act(() => toast({ tone: 'info', text: 'Timed', onDismiss }))
    await tick(5000)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
