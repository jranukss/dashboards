import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { onConflict } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { cx } from '../../ds/model'
import { Toast } from '../../ds/molecules/Toast'
import { AUTO_CLOSE_MS, hasTimer, undoOf } from './queue.ts'
import type { ToastItem } from './queue.ts'
import { NEWER_DATA, activate, closeToast, toast, toastStore, useShownToast } from './useToast.ts'

/** Focus in a place where Ctrl+Z means "undo my typing". */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
}

/** Counts down 5 s for a toast without an action; hovering or focusing it holds the time that is left. */
function useAutoClose(item: ToastItem, paused: boolean) {
  const left = useRef(AUTO_CLOSE_MS)
  const timed = hasTimer(item)
  useEffect(() => {
    if (!timed || paused) return
    const started = Date.now()
    const timer = setTimeout(() => closeToast(item.id), left.current)
    return () => {
      clearTimeout(timer)
      left.current -= Date.now() - started
    }
  }, [timed, paused, item.id])
}

/** One toast with its own hover, focus and timer, so a replacement starts clean. */
function ToastSlot({ item, canSave }: { item: ToastItem; canSave: boolean }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  useAutoClose(item, hovered || focused)
  const { action } = item
  const isUndo = action?.label === 'Undo'
  const waiting = isUndo && !canSave
  return (
    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <Toast tone={item.tone} action={action?.label} onAction={() => activate(item)} actionDisabled={waiting} actionTitle={waiting ? CANNOT_SAVE_REASON : undefined} shortcut={isUndo ? 'Ctrl Z' : undefined} onClose={() => closeToast(item.id)}>
        {item.text}
      </Toast>
    </div>
  )
}

/** An element that can take focus back: still on the page, enabled, visible and outside the toast region. */
function canTakeFocus(el: HTMLElement | null, region: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected || region?.contains(el)) return false
  if ((el as HTMLButtonElement).disabled) return false
  return !el.closest('[inert], [hidden]')
}

/**
 * Toasts never take focus, but Juan can Tab into one. Remember where he came from; when the toast holding
 * focus leaves the page or its focused button is disabled, put focus back there (else on `main`), unless the action already moved it (QA04.02-01).
 */
function useFocusReturn(region: RefObject<HTMLDivElement | null>, toastId: number | undefined, canSave: boolean) {
  const opener = useRef<HTMLElement | null>(null)
  const held = useRef<Element | null>(null)

  useEffect(() => {
    const node = region.current
    if (!node) return
    const onFocusIn = (e: FocusEvent) => {
      const from = e.relatedTarget
      if (!(from instanceof Node && node.contains(from))) opener.current = from instanceof HTMLElement ? from : null
      held.current = e.target as Element
    }
    const onFocusOut = () =>
      queueMicrotask(() => {
        if (held.current?.isConnected && !(held.current as HTMLButtonElement).disabled && !node.contains(document.activeElement)) held.current = null
      })
    node.addEventListener('focusin', onFocusIn)
    node.addEventListener('focusout', onFocusOut)
    return () => {
      node.removeEventListener('focusin', onFocusIn)
      node.removeEventListener('focusout', onFocusOut)
    }
  }, [region])

  useEffect(() => {
    const lost = held.current
    // A button that was focused and is now disabled (Undo while the server is down) has lost focus just like a removed one.
    if (!lost || (lost.isConnected && !(lost as HTMLButtonElement).disabled)) return
    held.current = null
    const back = opener.current
    opener.current = null
    // The store can re-render in the middle of the click handler; look once the action has returned.
    queueMicrotask(() => {
      const active = document.activeElement
      if (active && active !== document.body && active !== lost && active.isConnected) return
      const target = canTakeFocus(back, region.current) ? back : (document.getElementById('cc-main') ?? document.querySelector<HTMLElement>('main'))
      target?.focus()
    })
  }, [toastId, canSave, region])
}

/**
 * The one toast region of the app (Toast.md, handoff dialogs-and-toasts): bottom centre, or to the left of
 * the drawer while it is open. It also owns the keyboard path (Ctrl+Z runs the showing Undo) and shows the
 * "newer data" notice when a command meets a conflict (R-DATA-3).
 */
export function ToastRegion({ drawerOpen = false }: { drawerOpen?: boolean }) {
  const item = useShownToast()
  const region = useRef<HTMLDivElement>(null)
  const canSave = useCanSave()
  useFocusReturn(region, item?.id, canSave)

  useEffect(() => onConflict(() => toast({ tone: 'info', text: NEWER_DATA })), [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented) return
      if (isTextField(e.target) || !canSave) return
      const undo = undoOf(toastStore.getState())
      if (!undo) return
      e.preventDefault()
      activate(undo)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canSave])

  return <div ref={region} className={cx('cc-toast-region', drawerOpen && 'cc-toast-region--drawer')}>{item ? <ToastSlot key={item.id} item={item} canSave={canSave} /> : null}</div>
}
