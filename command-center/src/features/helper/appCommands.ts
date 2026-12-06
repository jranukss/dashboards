import { useEffect } from 'react'
import type { AppCommand } from '../../../shared/bridge.ts'
import { useOpenAppSession, useOpenConversation } from '../claude/useOpenAppSession.ts'
import { ccBridge } from './bridge.ts'
import { openQuitAndStop, quitAndStopFailed } from './quitAndStop.ts'

/**
 * Follows what main asks of the window (the bridge keeps one listener): the Quit and stop Claude confirm from the tray or the app menu, the failure of an attempt,
 * and a clicked OS notification (T20.10), which opens that session, on its oldest card when `focus` says so.
 */
export function useAppCommands() {
  const openCard = useOpenAppSession()
  const openSession = useOpenConversation()
  useEffect(() => {
    return ccBridge()?.onCommand?.((command: AppCommand) => {
      if (typeof command === 'object') return command.focus === 'card' ? openCard(command.sessionId) : openSession(command.sessionId)
      if (command === 'confirm-quit-and-stop') openQuitAndStop()
      else quitAndStopFailed()
    })
  }, [openCard, openSession])
}
