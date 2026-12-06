import { useState } from 'react'
import type { ClaudeSession } from '../../../shared/model.ts'
import { cache } from '../../data/cache.ts'
import { switchView } from '../../data/sessions.ts'
import { toast } from '../toasts/useToast.ts'
import type { SwitchAsk } from './SwitchConfirm.tsx'
import type { View } from './switchText.ts'

/** C-SW-5: why the switch failed, and the view the session stayed in. */
const failureText = (reason: string, from: View) => `Couldn't switch: ${reason.replace(/\.$/, '')}. The ${from === 'terminal' ? 'terminal' : 'chat'} is still open.`

/**
 * Switching a session between the chat and the terminal from the page (T17.04, flows/switch-view.md). `pick` is the View switch's choice:
 * it asks Juan first when `busy` says a turn runs or a request waits (the server checks again and may ask too), then moves the session.
 * `switching` is the view being started, for as long as the helper takes; `arriving` stays set until the page has put focus in the new view.
 */
export function useViewSwitch(sessionId: string, session: ClaudeSession | undefined, busy: () => Pick<SwitchAsk, 'reason' | 'queued'> | undefined) {
  const [switching, setSwitching] = useState<View>()
  const [ask, setAsk] = useState<SwitchAsk>()
  const [arriving, setArriving] = useState<View>()

  async function move(to: View, force: boolean) {
    if (!session || switching) return
    setAsk(undefined)
    setSwitching(to)
    setArriving(to)
    const answer = await switchView(sessionId, to, force)
    setSwitching(undefined)
    if (!answer.ok) {
      setArriving(undefined)
      toast({ tone: 'warning', text: failureText(answer.reason ?? answer.error, session.view) })
    } else if ('needsConfirm' in answer) {
      // The page did not know a turn had started or a request had come: ask now.
      setArriving(undefined)
      setAsk({ to, reason: answer.reason, queued: answer.queued })
    } else {
      cache.settleSession(answer.session)
    }
  }

  return {
    switching,
    ask,
    arriving,
    arrived: () => setArriving(undefined),
    pick(to: View) {
      if (!session || switching || to === session.view) return
      const asked = busy()
      if (asked) setAsk({ to, ...asked })
      else void move(to, false)
    },
    confirm: () => ask && void move(ask.to, true),
    cancel: () => setAsk(undefined),
  }
}
