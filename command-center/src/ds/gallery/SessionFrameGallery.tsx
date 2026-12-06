import { useEffect, useRef, useState } from 'react'
import { Button } from '../atoms/Button'
import { ActivityGroup } from '../molecules/ActivityGroup'
import { ChatMessage } from '../molecules/ChatMessage'
import type { MenuItem } from '../molecules/Menu'
import { SessionNote } from '../molecules/SessionNote'
import { Composer, type ComposerProps, type PermissionMode } from '../organisms/Composer'
import { SessionHeader, type SessionHeaderProps } from '../organisms/SessionHeader'
import { SessionLog } from '../organisms/SessionLog'
import { Section, State } from './parts'

const none = () => {}
const models = [
  { value: 'sonnet', label: 'Sonnet', desc: 'Fast, for most work.' },
  { value: 'opus', label: 'Opus', desc: 'Slower, for hard problems.' },
]
const readOnlyTag = { label: 'Read-only', description: "Claude can read files and search the web. It can't change anything." }
const longText = Array.from({ length: 24 }, (_, i) => `Line ${i + 1} of a long message that keeps growing the box until it reaches its limit.`).join('\n')
const queued = [
  { id: 'a', text: 'Then update the changelog and the readme when the tests pass' },
  { id: 'b', text: 'Thanks' },
]
const pausedOne = [{ id: 'p1', text: 'Also rename the helper to parseRedirect' }]
const pausedThree = [
  { id: 'p1', text: 'Also rename the helper to parseRedirect' },
  { id: 'p2', text: 'Then add a test for a relative path' },
  { id: 'p3', text: 'And update the changelog' },
]
const pausedLong = [
  { id: 'p1', text: `${'A message that keeps going so its row has to wrap and then be cut after four lines. '.repeat(6)}\nAnd a second paragraph.` },
  { id: 'p2', text: `https://example.com/${'a-very-long-single-word-that-has-no-break/'.repeat(4)}` },
]
const crumbs = [
  { label: 'Playground', href: '#', color: 'teal' },
  { label: 'Claude sessions', href: '#' },
  { label: 'Fix the login copy' },
]
const longTitle = `Fix the login copy ${'and keep every caller working '.repeat(7)}`
const longFolder = `C:/Users/someone/Documents/projects/${'a-very-long-folder-name/'.repeat(8)}acme-portal`
const menu = (working: boolean, withDelete = true): MenuItem[] => [
  ...(working ? [{ label: 'Stop', icon: 'stop' as const, onSelect: none }] : []),
  { label: 'Open folder', icon: 'folder' as const, onSelect: none },
  { label: 'Close', icon: 'close' as const, onSelect: none },
  ...(withDelete ? [{ label: 'Delete session', icon: 'trash' as const, danger: true, onSelect: none }] : []),
]

/** A composer with its own text, mode and model, and a line saying what it was asked to send. */
function LiveComposer(props: ComposerProps & { start?: string }) {
  const { start = '', ...rest } = props
  const [value, setValue] = useState(start)
  const [mode, setMode] = useState<PermissionMode>('default')
  const [model, setModel] = useState('sonnet')
  const [sent, setSent] = useState<string[]>([])
  return (
    <div className="ds-gallery__sframe">
      <Composer
        models={models}
        {...rest}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onSend={() => {
          setSent((s) => [...s, value])
          setValue('')
        }}
        mode={mode}
        onModeChange={setMode}
        model={model}
        onModelChange={setModel}
      />
      {sent.length ? <p className="caption ds-gallery__muted">{`Sent: ${JSON.stringify(sent[sent.length - 1])} (${sent.length} so far)`}</p> : null}
    </div>
  )
}

interface PausedRow {
  id: string
  text: string
  sendError?: string
}

/** A composer whose paused and queued rows work the way a page will wire them: Send and Remove take a row out, Edit opens the box, Save keeps the text. */
function PausedComposer(props: ComposerProps & { rows?: PausedRow[]; later?: PausedRow[]; edit?: { id: string; text: string } }) {
  const { rows = [], later = [], edit, ...rest } = props
  const [paused, setPaused] = useState(rows)
  const [queuedRows, setQueuedRows] = useState(later)
  const [editing, setEditing] = useState(edit)
  const find = (id: string) => [...paused, ...queuedRows].find((r) => r.id === id)
  const save = () => {
    if (!editing) return
    const apply = (list: PausedRow[]) => list.map((r) => (r.id === editing.id ? { ...r, text: editing.text.trim(), sendError: undefined } : r))
    setPaused(apply)
    setQueuedRows(apply)
    setEditing(undefined)
  }
  return (
    <LiveComposer
      {...rest}
      paused={paused}
      queued={queuedRows}
      editing={editing}
      onSendPaused={(id) => setPaused((l) => l.filter((r) => r.id !== id))}
      onRemovePaused={(id) => setPaused((l) => l.filter((r) => r.id !== id))}
      onRemoveQueued={(id) => setQueuedRows((l) => l.filter((r) => r.id !== id))}
      onResume={() => setPaused([])}
      onRemoveAllPaused={() => setPaused([])}
      onEdit={(id) => setEditing({ id, text: find(id)?.text ?? '' })}
      onEditChange={(e) => setEditing((cur) => (cur ? { ...cur, text: e.target.value } : cur))}
      onEditSave={save}
      onEditCancel={() => setEditing(undefined)}
    />
  )
}

/** Opens the real permission pill once, so its menu is on screen for the gallery and its screenshots. */
function OpenPill() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.click()
    // The menu stays on screen; focus is not left inside it, so the page does not open with a stolen focus.
    requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
  }, [])
  return (
    <div ref={box} className="ds-gallery__sframe ds-gallery__reserve--up">
      <Composer models={models} mode="acceptEdits" model="sonnet" value="" onChange={none} onModeChange={none} />
    </div>
  )
}

/** A header whose title edits the way a page will wire it: blur saves, Escape and an empty title revert. */
function LiveHeader(props: SessionHeaderProps) {
  const [title, setTitle] = useState(props.title)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [view, setView] = useState<'chat' | 'terminal'>('chat')
  return (
    <SessionHeader
      {...props}
      title={title}
      editing={editing}
      draft={draft}
      view={view}
      onViewChange={setView}
      onDraftChange={(e) => setDraft(e.target.value)}
      onRename={() => {
        setDraft(title)
        setEditing(true)
      }}
      onCommit={() => {
        if (draft.trim()) setTitle(draft.trim())
        setEditing(false)
      }}
      onCancel={() => setEditing(false)}
    />
  )
}

const messages = (
  <>
    <ChatMessage from="you" time="10:41">Fix the login redirect so it keeps the query string.</ChatMessage>
    <ActivityGroup items={[{ kind: 'read', label: 'Read redirect.ts' }, { kind: 'edit', label: 'Edited redirect.ts' }, { kind: 'run', label: 'Ran npm test', detail: 'PASS 12 tests' }]} time="10:42" />
    <ChatMessage from="claude" variant="plain" time="10:42" final>I kept the query string when the page redirects and added a test for it. All 12 tests pass.</ChatMessage>
    <SessionNote kind="result" title="Finished in 1 min 20 s" />
  </>
)
const many = Array.from({ length: 14 }, (_, i) => (
  <ChatMessage key={i} from={i % 2 ? 'claude' : 'you'} variant={i % 2 ? 'plain' : 'bubble'}>{`Message ${i + 1}: a line of conversation that makes the log taller than its box.`}</ChatMessage>
))

/** The T16.09 session frame: Composer, SessionHeader and SessionLog in every state. */
export function SessionFrameGallery() {
  return (
    <Section id="ds-session-frame" title="Session frame">
      <State label="Composer, idle (type, Shift+Enter for a line, Enter to send; the mode and model pills are live)">
        <LiveComposer />
      </State>
      <State label="Composer, typing">
        <LiveComposer start="Please also check the redirect for relative paths" />
      </State>
      <State label="Composer, pill menu open (the permission pill, opening upward)">
        <OpenPill />
      </State>
      <State label="Composer, working: Stop and Queue message, two queued rows tagged Queued with Remove">
        <LiveComposer working queued={queued} onStop={none} onRemoveQueued={none} onEdit={none} start="Next, run the linter" />
      </State>
      <State label="Composer, waiting on a request (hint)">
        <LiveComposer waiting />
      </State>
      <State label="Composer, disabled: helper unreachable (C-CHAT-15)">
        <LiveComposer disabledReason="Can't send right now: Command Center is reconnecting to its background helper." />
      </State>
      <State label="Composer, disabled: folder missing, with Change folder (C-CHAT-16)">
        <LiveComposer disabledReason="Can't send: Playground's folder isn't on this machine any more." disabledAction={<Button size="sm" variant="secondary" onClick={none}>Change folder</Button>} />
      </State>
      <State label="Composer, disabled: archived project (C-SES-11)">
        <LiveComposer disabledReason="This project is archived. Unarchive it to continue." />
      </State>
      <State label="Composer, disabled: switching view (C-CHAT-17)">
        <LiveComposer disabledReason="Switching to the terminal…" />
      </State>
      <State label="Composer, read-only">
        <LiveComposer readOnly />
      </State>
      <State label="Composer, locked mode: the Read-only tag replaces the permission pill (C-SES-10)">
        <LiveComposer lockedMode={readOnlyTag} />
      </State>
      <State label="Composer, long text (grows to 220 px, then scrolls)">
        <LiveComposer start={longText} />
      </State>
      <State label="Composer, narrow (a 320 px box; below a 480 px window the buttons fill the row)">
        <div className="ds-gallery__narrowbox">
          <LiveComposer working queued={queued} start="Next" onStop={none} onRemoveQueued={none} onEdit={none} />
        </div>
      </State>
      <State label="Composer, one paused message (the paused line, Resume and Remove all, Send, Edit, Remove)">
        <PausedComposer rows={pausedOne} />
      </State>
      <State label="Composer, three paused messages and one queued below">
        <PausedComposer rows={pausedThree} later={[{ id: 'q1', text: 'Thanks' }]} working />
      </State>
      <State label="Composer, a failed send (C-CHAT-29)">
        <PausedComposer rows={[{ id: 'p1', text: 'Also rename the helper to parseRedirect', sendError: 'the helper is not reachable' }, ...pausedThree.slice(1, 2)]} />
      </State>
      <State label="Composer, editing a paused row (the other row's Edit, Resume and Remove all are off)">
        <PausedComposer rows={pausedThree.slice(0, 2)} edit={{ id: 'p1', text: pausedThree[0].text }} />
      </State>
      <State label="Composer, editing a paused row with a blank box (Save is off)">
        <PausedComposer rows={pausedThree.slice(0, 2)} edit={{ id: 'p1', text: '' }} />
      </State>
      <State label="Composer, editing a queued row">
        <PausedComposer rows={pausedOne} later={[{ id: 'q1', text: 'Then update the changelog and the readme when the tests pass' }]} working edit={{ id: 'q1', text: 'Then update the changelog and the readme when the tests pass' }} />
      </State>
      <State label="Composer, the too-late note (C-CHAT-33)">
        <PausedComposer rows={pausedOne} note="Claude already has this message." />
      </State>
      <State label="Composer, paused rows with the helper unreachable (C-CHAT-15: every button off)">
        <PausedComposer rows={pausedThree.slice(0, 2)} later={[{ id: 'q1', text: 'Thanks' }]} pausedDisabled={{ all: true }} disabledReason="Can't send right now: Command Center is reconnecting to its background helper." />
      </State>
      <State label="Composer, paused rows with the folder missing (C-CHAT-16: Send and Resume off)">
        <PausedComposer rows={pausedThree.slice(0, 2)} pausedDisabled={{ send: true }} disabledReason="Can't send: Playground's folder isn't on this machine any more." />
      </State>
      <State label="Composer, paused rows while switching view (C-CHAT-17)">
        <PausedComposer rows={pausedOne} pausedDisabled={{ send: true }} disabledReason="Switching to the terminal…" />
      </State>
      <State label="Composer, paused rows in an archived project (read-only: rows without buttons, no paused line)">
        <PausedComposer rows={pausedThree.slice(0, 2)} later={[{ id: 'q1', text: 'Thanks' }]} readOnly disabledReason="This project is archived. Unarchive it to continue." />
      </State>
      <State label="Composer, a press on its way (Resume shows its spinner, Remove all is off)">
        <PausedComposer rows={pausedThree} pausedBusy="resume" />
      </State>
      <State label="Composer, paused rows with long text (four lines, then cut; a very long word wraps)">
        <PausedComposer rows={pausedLong} />
      </State>
      <State label="Composer, paused rows narrow (a 320 px box: the buttons wrap under the text)">
        <div className="ds-gallery__narrowbox">
          <PausedComposer rows={pausedThree.slice(0, 2)} later={[{ id: 'q1', text: 'Thanks' }]} />
        </div>
      </State>
      <State label="Composer, editing narrow (a 320 px box)">
        <div className="ds-gallery__narrowbox">
          <PausedComposer rows={pausedThree.slice(0, 2)} edit={{ id: 'p1', text: pausedThree[0].text }} />
        </div>
      </State>
      <State label="SessionHeader, working (Stop in the menu). Narrow: below 640 px the View switch and menu sit under the title (the narrow shots)">
        <LiveHeader title="Fix the login copy" crumbs={crumbs} state="working" activity="Editing calc.py" folder="acme-portal" fullFolder="C:/projects/acme-portal" menu={menu(true)} />
      </State>
      <State label="SessionHeader, waiting for you">
        <LiveHeader title="Fix the login copy" crumbs={crumbs} state="waiting" activity="Run npm test?" folder="acme-portal" menu={menu(false)} />
      </State>
      <State label="SessionHeader, idle (click the pen to edit the title: blur saves, Escape reverts, empty reverts)">
        <LiveHeader title="Review the release notes" crumbs={crumbs} state="idle" folder="acme-portal" menu={menu(false)} />
      </State>
      <State label="SessionHeader, stopped">
        <LiveHeader title="Review the release notes" crumbs={crumbs} state="stopped" folder="acme-portal" menu={menu(false)} />
      </State>
      <State label="SessionHeader, editing the title">
        <SessionHeader title="Review the release notes" crumbs={crumbs} state="idle" editing draft="Review the release notes" onDraftChange={none} menu={menu(false)} />
      </State>
      <State label="SessionHeader, read-only (archived): no pen, View locked">
        <SessionHeader title="Review the release notes" crumbs={crumbs} state="idle" readOnly viewDisabled menu={[{ label: 'Close', icon: 'close', onSelect: none }]} />
      </State>
      <State label="SessionHeader, long title and long folder (the title wraps, the folder is cut with the full path in its tooltip)">
        <SessionHeader title={longTitle} crumbs={crumbs} onRename={none} state="working" activity="Reading src/features/claude/components/session/very/deep/folder/file.test.tsx" folder={longFolder} fullFolder={longFolder} menu={menu(true)} />
      </State>
      <State label="SessionLog, with messages (a result line ends the turn)">
        <div className="ds-gallery__log">
          <SessionLog status="Claude finished">{messages}</SessionLog>
        </div>
      </State>
      <State label="SessionLog, working: the working line with the activity and elapsed time">
        <div className="ds-gallery__log">
          <SessionLog working={{ activity: 'Editing calc.py', elapsed: '2 min' }} status="Claude is working">{messages}</SessionLog>
        </div>
      </State>
      <State label="SessionLog, waiting for you (C-CHAT-21)">
        <div className="ds-gallery__log">
          <SessionLog waiting="Waiting for you" status="Run npm test?">{messages}</SessionLog>
        </div>
      </State>
      <State label="SessionLog, long and scrolled up: the New messages control (C-CHAT-23)">
        <div className="ds-gallery__log">
          <SessionLog jump onJump={none} working={{ activity: 'Editing calc.py', elapsed: '3 min' }}>{many}</SessionLog>
        </div>
      </State>
    </Section>
  )
}
