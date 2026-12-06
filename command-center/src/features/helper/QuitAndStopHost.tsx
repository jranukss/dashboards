import { useLoaded, useSessions } from '../../data/cache.ts'
import { isRunning } from '../../../shared/sessions.ts'
import { QuitAndStopDialog } from '../settings/QuitAndStopDialog.tsx'
import { cancelQuitAndStop, confirmQuitAndStop, useQuitAndStop } from './quitAndStop.ts'
import { useAppCommands } from './appCommands.ts'

/**
 * Draws the Quit and stop Claude confirm wherever it was asked for (the Settings button, the app menu, the tray) and listens for main's commands.
 * The count is the page's own, live from the session events, so a session that starts while the dialog is open changes its body and the dialog stays; once Stop and
 * quit is pressed it is frozen, so the body does not count down to none while the sessions stop.
 */
export function QuitAndStopHost() {
  useAppCommands()
  const { open, busy, failed, frozen } = useQuitAndStop()
  const sessions = useSessions()
  const loaded = useLoaded()
  // Not before the first state arrived: a count of 0 that only means "not loaded yet" must not be read out.
  if (!open || !loaded) return null
  const live = { active: sessions.filter(isRunning).length, waiting: sessions.filter((s) => s.state === 'waiting').length }
  const { active, waiting } = frozen ?? live
  return <QuitAndStopDialog active={active} waiting={waiting} busy={busy} failed={failed} onCancel={cancelQuitAndStop} onConfirm={() => confirmQuitAndStop({ active, waiting })} />
}
