/**
 * xterm.js behind the narrow interface the terminal view uses (T17.02), so the view's logic is tested with a fake and this file with the app
 * (tests/e2e-app/terminal.spec.ts). It is loaded on demand: the page that never shows a terminal never pays for xterm.
 */
import '@xterm/xterm/css/xterm.css'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { WebglAddon } from '@xterm/addon-webgl'
import { Terminal } from '@xterm/xterm'
import { FONT_SIZE, type TerminalHandle } from './terminalHandle.ts'
import type { TerminalTheme } from './terminalTheme.ts'

const LINE_HEIGHT = 1.2
const SCROLLBACK = 5000

/** A link in the output goes through the window-open handler to the default browser (`keepOnOrigin`); the page itself never navigates. */
function openLink(_event: MouseEvent, uri: string) {
  window.open(uri, '_blank', 'noopener')
}

export function createXterm(theme: TerminalTheme): TerminalHandle {
  const term = new Terminal({
    fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim(),
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    minimumContrastRatio: 4.5,
    screenReaderMode: false,
    scrollback: SCROLLBACK,
    theme,
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.loadAddon(new WebLinksAddon(openLink))
  return {
    get cols() {
      return term.cols
    },
    get rows() {
      return term.rows
    },
    open(host) {
      term.open(host)
      try {
        // The WebGL renderer keeps glyphs on the cell grid; without it (no GPU) xterm keeps its DOM renderer.
        const webgl = new WebglAddon()
        webgl.onContextLoss(() => webgl.dispose())
        term.loadAddon(webgl)
      } catch {
        // The DOM renderer stays.
      }
      fit.fit()
    },
    write: (data) => term.write(data),
    reset: () => term.reset(),
    focus: () => term.focus(),
    fit: () => fit.fit(),
    setTheme: (next) => {
      term.options.theme = next
    },
    selection: () => term.getSelection(),
    onKey: (handler) => term.attachCustomKeyEventHandler(handler),
    onInput: (listener) => void term.onData(listener),
    onResize: (listener) => void term.onResize(listener),
    onSelection: (listener) => void term.onSelectionChange(listener),
    dispose: () => term.dispose(),
  }
}
