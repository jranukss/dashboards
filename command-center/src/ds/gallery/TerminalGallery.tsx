import { useState } from 'react'
import { Button } from '../atoms/Button'
import { StartupNotice } from '../organisms/StartupNotice'
import { TerminalPane } from '../organisms/TerminalPane'
import { Section, State } from './parts'

const macKeys = 'Press Command plus right bracket or Command plus left bracket to leave.'
const longPath = `C:/Users/Me/AppData/Roaming/Command Center/logs/${'a-very-long-folder-name/'.repeat(12)}host.log`

/** A stand-in for the xterm host: coloured text on the screen, so the --term-* tokens show. */
function Host() {
  return (
    <pre>
      <span className="cc-ansi-2">~/playground</span> <span className="cc-ansi-4">main</span>{'\n'}
      <span className="cc-ansi-1">error</span> <span className="cc-ansi-3">warning</span> <span className="cc-ansi-6">info</span> <span className="cc-term__sel">selected text</span>{'\n'}
      {'> '}<span className="cc-term__cursor" />
    </pre>
  )
}

/** The T16.11 terminal frame, in every state. */
export function TerminalGallery() {
  const [calls, setCalls] = useState('none')
  return (
    <Section id="ds-terminal" title="Terminal frame">
      <State label="Connecting (C-START-24)">
        <div className="ds-gallery__stack"><TerminalPane state="connecting" copyDisabled /></div>
      </State>
      <State label="Live, Copy selection disabled (no selection) with a hidden reason">
        <div className="ds-gallery__stack"><TerminalPane state="live" copyDisabled><Host /></TerminalPane></div>
      </State>
      <State label={`Live, Copy selection enabled; a Mac example (Cmd keys, Command description) · last call: ${calls}`}>
        <div className="ds-gallery__stack">
          <TerminalPane state="live" copyDisabled={false} onCopy={() => setCalls('onCopy')}><Host /></TerminalPane>
          <TerminalPane state="live" leaveKey="Cmd+] or Cmd+[" keysDescription={macKeys} pasteHint="Copy: Cmd C · Paste: Cmd V"><Host /></TerminalPane>
        </div>
      </State>
      <State label="Exited with Start again (C-TERM-2)">
        <div className="ds-gallery__stack"><TerminalPane state="exited" exitCode={0} onRestart={() => setCalls('onRestart')} copyDisabled><Host /></TerminalPane></div>
      </State>
      <State label="Reconnecting (C-TERM-3): the screen keeps its output">
        <div className="ds-gallery__stack"><TerminalPane state="reconnecting" copyDisabled><Host /></TerminalPane></div>
      </State>
      <State label="Failed with Try again">
        <div className="ds-gallery__stack"><TerminalPane state="failed" reason="The terminal closed before Claude started." onRetry={() => setCalls('onRetry')} copyDisabled /></div>
      </State>
    </Section>
  )
}

const copyLog = (set: (v: string) => void) => () => set('onCopyPath')

function Notices({ busy, setCalls }: { busy: boolean; setCalls: (v: string) => void }) {
  const actions = (loading?: boolean) => (
    <>
      <Button variant="primary" icon="refresh" loading={loading} onClick={() => setCalls('onRetry')}>Try again</Button>
      <Button variant="secondary" icon="copy" onClick={copyLog(setCalls)}>Copy log path</Button>
    </>
  )
  const path = 'C:/Users/Me/AppData/Roaming/Command Center/logs/host.log'
  return (
    <div className="ds-gallery__notices">
      <StartupNotice title="Command Center couldn't start its background helper" actions={actions(busy)}>
        The port is already in use. Details are in {path}.
      </StartupNotice>
      <StartupNotice title="The background helper keeps stopping" actions={actions()}>
        It stopped 3 times in a minute, so Command Center stopped restarting it. Details are in {path}.
      </StartupNotice>
      <StartupNotice title="Command Center can't reach its background helper" actions={actions()}>
        The helper did not answer. Command Center didn&apos;t start a second one, so nothing runs twice. Details are in {path}.
      </StartupNotice>
      <StartupNotice title="Command Center couldn't start its background helper" reason={'Error: listen EADDRINUSE\n'.repeat(30)} logPath={longPath} onCopyPath={copyLog(setCalls)} actions={actions()} />
    </div>
  )
}

/** The T16.11 whole-window notice. The demo mounts on a click, so Try again takes focus when the notices appear. */
export function StartupNoticeGallery() {
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [calls, setCalls] = useState('none')
  return (
    <Section id="ds-startupnotice" title="Startup notice">
      <State label={`C-HLP-12 (Try again busy), C-HLP-13, C-HLP-14, and a long reason with a long log path · last call: ${calls}`}>
        <div className="ds-gallery__stack">
          <div className="ds-gallery__actions">
            <Button variant="secondary" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide the notices' : 'Show the notices'}</Button>
            {shown ? <Button variant="ghost" aria-pressed={busy} onClick={() => setBusy(!busy)}>Toggle busy Try again</Button> : null}
          </div>
        </div>
        {shown ? <Notices busy={busy} setCalls={setCalls} /> : null}
      </State>
    </Section>
  )
}
