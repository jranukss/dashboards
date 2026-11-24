/**
 * What xterm's key handler takes before it encodes a key (T17.02, architecture §5.6): the area keys, and Ctrl+Shift+C and Ctrl+Shift+V.
 * Every other key, the Escape key, Tab and the other Ctrl keys included, goes to Claude Code.
 */
import { areaKeyDirection, type Direction } from './areas.ts'

export type TerminalKey = { kind: 'area'; direction: Direction } | { kind: 'copy' } | { kind: 'paste' }

type KeyFacts = Pick<KeyboardEvent, 'type' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'isComposing'>

/**
 * The key `event` is, when the terminal takes it; undefined when it belongs to Claude Code. Keydown only: xterm asks the handler again for the
 * keypress of the same stroke, and a taken key is not given to it twice. The copy and paste keys are the Windows and Linux ones; on macOS
 * Cmd+C and Cmd+V go through the Edit menu (T14.08) and Ctrl+Shift+C is Claude's.
 */
export function terminalKey(event: KeyFacts, platform: string): TerminalKey | undefined {
  if (event.type !== 'keydown' || event.isComposing) return undefined
  const direction = areaKeyDirection(event, platform)
  if (direction) return { kind: 'area', direction }
  if (platform === 'darwin' || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) return undefined
  return event.code === 'KeyC' ? { kind: 'copy' } : event.code === 'KeyV' ? { kind: 'paste' } : undefined
}
