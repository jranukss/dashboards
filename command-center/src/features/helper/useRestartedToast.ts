import { useEffect } from 'react'
import { toast } from '../toasts/useToast.ts'
import { helperBridge } from './bridge.ts'
import { restartedLine } from './copy.ts'

/** The page a restart asked for loads on the new helper, so its toast (C-HLP-9) is shown here, once, by the page that comes after. */
export function useRestartedToast() {
  useEffect(() => {
    void helperBridge()?.takeRestarted().then((told) => {
      if (told) toast({ tone: 'success', text: restartedLine(told.stopped) })
    }, () => {})
  }, [])
}
