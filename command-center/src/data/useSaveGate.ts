import { CANNOT_SAVE_REASON, useCanSave } from './useCanSave.ts'

/**
 * Spread onto a Button or IconButton that sends a command: while the server is unreachable it stays focusable, ignores
 * activation and is described by `CANNOT_SAVE_REASON` (TR-024). Add a native `disabled` only for states with no reason.
 */
export function useSaveGate(): { disabledReason: string | undefined } {
  return { disabledReason: useCanSave() ? undefined : CANNOT_SAVE_REASON }
}
