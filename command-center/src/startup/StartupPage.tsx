import { useEffect, useState } from 'react'
import type { StartupBridge, StartupInfo, StartupState } from '../../shared/bridge.ts'
import { Button } from '../ds/atoms/Button'
import { StartupNotice } from '../ds/organisms/StartupNotice'
import { useTheme } from '../ds/theme'
import { startupBody, TITLES } from './copy.ts'

const COPIED_MS = 4000

export interface StartupPageProps {
  /** The state in the URL; Try again may change it (the new reason can be another kind). */
  initial: StartupState
  bridge: StartupBridge
}

/** The page the window shows when the background helper cannot serve the app (T20.05). It follows the Windows colour scheme. */
export function StartupPage({ initial, bridge }: StartupPageProps) {
  useTheme('system')
  const [state, setState] = useState(initial)
  const [info, setInfo] = useState<StartupInfo>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    let live = true
    void bridge.info().then((read) => live && setInfo(read))
    return () => void (live = false)
  }, [bridge])

  // "Copied path" goes after a moment.
  useEffect(() => {
    if (status !== 'Copied path') return
    const timer = setTimeout(() => setStatus(''), COPIED_MS)
    return () => clearTimeout(timer)
  }, [status])

  async function tryAgain() {
    setBusy(true)
    setStatus('Starting the background helper again…')
    try {
      const result = await bridge.retry()
      // On success the window loads the app and this page goes away; it stays busy until then.
      if (result.ok) return
      setState(result.state)
      setInfo((now) => ({ logPath: now?.logPath ?? '', reason: result.reason }))
      setStatus('')
    } catch (e) {
      setInfo((now) => ({ logPath: now?.logPath ?? '', reason: (e as Error).message }))
      setStatus('')
    }
    setBusy(false)
  }

  async function copyLogPath() {
    try {
      await bridge.copyLogPath()
      setStatus('Copied path')
    } catch {
      setStatus('Couldn’t copy the path. Select it and copy it by hand.')
    }
  }

  if (!info) return null
  return (
    <StartupNotice
      title={TITLES[state]}
      actions={
        <>
          <Button variant="primary" icon="refresh" loading={busy} onClick={() => void tryAgain()}>Try again</Button>
          <Button variant="secondary" icon="copy" onClick={() => void copyLogPath()}>Copy log path</Button>
          <span role="status" className="caption">{status}</span>
        </>
      }
    >
      {startupBody(state, info.reason, info.logPath)}
    </StartupNotice>
  )
}
