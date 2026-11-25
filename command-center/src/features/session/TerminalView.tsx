/**
 * The terminal view of the session page (T17.02): Claude Code's own screen, xterm.js inside the TerminalPane frame, talking to the
 * helper over the terminal WebSocket (`src/data/terminal.ts`). Closing the pane closes the socket and never the process.
 * Architecture §5.2 and §5.6.
 */
import { useEffect, useRef, useState } from 'react'
import { connectTerminal, type TerminalEnd } from '../../data/terminal.ts'
import { TerminalPane, type TerminalPaneProps } from '../../ds/organisms/TerminalPane'
import { toast } from '../toasts/useToast.ts'
import { currentPlatform, type Direction } from './areas.ts'
import { DEFAULT_BRACKETS, layoutBrackets, terminalWords } from './terminalCopy.ts'
import { splitInput } from './terminalInput.ts'
import { terminalKey } from './terminalKeys.ts'
import { readTheme, watchTheme } from './terminalTheme.ts'
import { FONT_SIZE, type CreateTerminal, type TerminalHandle } from './terminalHandle.ts'

/** How many times a pane whose helper went away tries again, after 0.5 s, 1 s, 2 s and so on up to 8 s, before it gives up. */
const MAX_RECONNECTS = 6
const backoff = (attempt: number) => Math.min(500 * 2 ** attempt, 8_000)
const FONT = `${FONT_SIZE}px "Geist Mono Variable"`

const loadXterm: CreateTerminal = (theme) => import('./xtermHost.ts').then((host) => host.createXterm(theme))

interface Pane {
  state: NonNullable<TerminalPaneProps['state']>
  reason?: string
}

export interface TerminalViewProps {
  sessionId: string
  /** The area keys, Ctrl+] and Ctrl+[ (Cmd on macOS): the page moves focus. */
  onAreaKey: (direction: Direction) => void
  platform?: string
  /** The pane opens after a switch from the chat (T17.04): focus goes into the terminal once it is up, not on the page's title. */
  focusOnOpen?: boolean
  /** The seams the tests replace: the socket and xterm. */
  connect?: typeof connectTerminal
  createTerminal?: CreateTerminal
}

export function TerminalView({ sessionId, onAreaKey, platform = currentPlatform(), focusOnOpen = false, connect = connectTerminal, createTerminal = loadXterm }: TerminalViewProps) {
  // Only the way the pane opened counts; a later change of the prop must not pull focus back in.
  const focusFirst = useRef(focusOnOpen)
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<TerminalHandle>(undefined)
  const restart = useRef<() => void>(() => undefined)
  const areaKey = useRef(onAreaKey)
  useEffect(() => {
    areaKey.current = onAreaKey
  })
  const [pane, setPane] = useState<Pane>({ state: 'connecting' })
  // Whether the process is gone and the pane offers a button (Start again, Try again): Tab then leaves the terminal for it.
  const stopped = useRef(false)
  useEffect(() => {
    stopped.current = pane.state === 'exited' || pane.state === 'failed'
  }, [pane.state])
  const [selected, setSelected] = useState(false)
  const [brackets, setBrackets] = useState(DEFAULT_BRACKETS)

  useEffect(() => {
    let current = true
    void layoutBrackets().then((layout) => current && setBrackets(layout))
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    const element = host.current!
    let alive = true
    let screen: TerminalHandle | undefined
    let socket: ReturnType<typeof connectTerminal> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    const stops: (() => void)[] = []

    const ended = (end: TerminalEnd) => {
      if (end.kind === 'exit') setPane({ state: 'exited' })
      // The helper refused the open ("This session is already open in the chat") or a frame: retrying changes nothing until Juan acts.
      else if (end.kind === 'refused' || end.reason) setPane({ state: 'failed', reason: end.reason })
      else if (attempts >= MAX_RECONNECTS) setPane({ state: 'failed' })
      else {
        setPane({ state: 'reconnecting' })
        retry = setTimeout(() => {
          screen!.reset()
          attach()
        }, backoff(attempts++))
      }
    }

    // The helper replays its buffer first, so the screen starts empty on every attach.
    function attach() {
      const next = connect(sessionId)
      socket = next
      let heard = false
      next.onData((data) => {
        if (!heard) {
          heard = true
          attempts = 0
          setPane({ state: 'live' })
        }
        screen!.write(data)
      })
      next.onExit((end) => socket === next && ended(end))
      next.open(screen!.cols, screen!.rows)
      // A terminal that already runs keeps its size from the last pane: tell it this one's.
      next.resize(screen!.cols, screen!.rows)
    }

    restart.current = () => {
      clearTimeout(retry)
      socket?.close()
      attempts = 0
      // The button that asked (Start again, Try again) goes with the state it was in: focus moves into the terminal first.
      screen!.focus()
      screen!.reset()
      setPane({ state: 'connecting' })
      attach()
    }

    const onKey = (event: KeyboardEvent) => {
      // Nothing runs to take a Tab, and the button is the next stop (WCAG 2.1.2, 2.1.1): xterm leaves the key to the browser, which moves focus.
      if (stopped.current && event.type === 'keydown' && event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) return false
      const key = terminalKey(event, platform)
      if (!key) return true
      if (key.kind === 'area') {
        event.preventDefault()
        areaKey.current(key.direction)
      } else if (key.kind === 'copy') {
        event.preventDefault()
        void copySelection(screen!)
      }
      // Paste: refusing the key keeps xterm from encoding it, and the browser's own paste event reaches xterm.
      return false
    }

    void (async () => {
      // xterm measures a cell when it opens: with the fallback font every glyph would be off the grid.
      await document.fonts?.load(FONT).catch(() => undefined)
      if (!alive) return
      const created = await createTerminal(readTheme(element))
      if (!alive) return created.dispose()
      screen = created
      term.current = created
      created.open(element)
      if (focusFirst.current) created.focus()
      created.onKey(onKey)
      created.onInput((data) => splitInput(data).forEach((piece) => socket?.send(piece)))
      created.onResize(({ cols, rows }) => socket?.resize(cols, rows))
      created.onSelection(() => setSelected(created.selection() !== ''))
      const observer = new ResizeObserver(() => created.fit())
      observer.observe(element)
      stops.push(() => observer.disconnect(), watchTheme(() => created.setTheme(readTheme(element))))
      attach()
    })()

    return () => {
      alive = false
      clearTimeout(retry)
      stops.forEach((stop) => stop())
      // Detached first, so its closing is not heard as the helper going away.
      const last = socket
      socket = undefined
      last?.close()
      screen?.dispose()
      term.current = undefined
    }
  }, [sessionId, platform, connect, createTerminal])

  const words = terminalWords(platform, brackets)
  return (
    <div className="cc-session__term">
      <TerminalPane
        state={pane.state}
        reason={pane.reason}
        leaveKey={words.leaveKey}
        keysDescription={words.keysDescription}
        pasteHint={words.pasteHint}
        onRestart={() => restart.current()}
        onRetry={() => restart.current()}
        onCopy={() => {
          if (term.current) void copySelection(term.current).then(() => term.current?.focus())
        }}
        copyDisabled={!selected}
      >
        <div ref={host} className="cc-xterm" />
      </TerminalPane>
    </div>
  )
}

async function copySelection(screen: TerminalHandle) {
  const text = screen.selection()
  if (text) await navigator.clipboard?.writeText(text).catch(() => toast({ tone: 'warning', text: "Couldn't copy the selection." }))
}
