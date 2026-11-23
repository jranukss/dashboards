import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

const scrollerOf = (root: RefObject<HTMLElement | null>) => root.current?.querySelector<HTMLElement>('.cc-slog__scroll') ?? null

/** Closer to the end than this counts as at the end. */
const END = 40
/** Closer to the top than this asks for older messages. */
const TOP = 120

/**
 * Keeps a session log at its end while it grows, unless Juan scrolled up to read: then it does not move and `jump` says new
 * messages arrived (C-CHAT-23). `changeKey` changes whenever something is added at the end. `onTop` runs near the top (older messages);
 * `prepended` changes when messages were added above, which keeps what Juan is reading in place.
 */
export function useScrollFollow(root: RefObject<HTMLElement | null>, { changeKey, prepended, onTop }: { changeKey: string; prepended: number; onTop?: () => void }) {
  const following = useRef(true)
  const [jump, setJump] = useState(false)
  const onTopRef = useRef(onTop)
  const height = useRef(0)

  useEffect(() => {
    onTopRef.current = onTop
  })

  useEffect(() => {
    const el = scrollerOf(root)
    if (!el) return
    const onScroll = () => {
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= END
      following.current = atEnd
      if (atEnd) setJump(false)
      if (el.scrollTop <= TOP) onTopRef.current?.()
    }
    el.addEventListener('scroll', onScroll)
    return () => el.removeEventListener('scroll', onScroll)
  }, [root])

  useLayoutEffect(() => {
    const el = scrollerOf(root)
    if (!el) return
    if (following.current) el.scrollTop = el.scrollHeight
    else setJump(true)
    height.current = el.scrollHeight
  }, [changeKey, root])

  useLayoutEffect(() => {
    const el = scrollerOf(root)
    if (!el) return
    el.scrollTop += el.scrollHeight - height.current
    height.current = el.scrollHeight
  }, [prepended, root])

  const jumpToEnd = useCallback(() => {
    const el = scrollerOf(root)
    if (el) el.scrollTop = el.scrollHeight
    following.current = true
    setJump(false)
  }, [root])

  return { jump, jumpToEnd }
}
