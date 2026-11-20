import { useState } from 'react'
import { TextArea } from '../atoms/TextArea'
import { AgendaPanel } from '../organisms/AgendaPanel'
import { AttentionPanel, type AttentionItem } from '../organisms/AttentionPanel'
import { ChatPanel, type ChatPanelMessage } from '../organisms/ChatPanel'
import { ClaudeWorkingPanel, type ClaudeWorkingItem } from '../organisms/ClaudeWorkingPanel'
import { ClientNotes } from '../organisms/ClientNotes'
import type { MeetingRowProps } from '../molecules/MeetingRow'
import { Section, State } from './parts'

const none = () => {}
const acme = { name: 'Acme portal', color: 'teal' }
const longQuestion = 'Should the old login stay available for customers who have not moved yet, or should we switch it off on the cut-over date and send everyone a reminder by email two weeks before that day? '.repeat(11).slice(0, 2000)

const meetings: MeetingRowProps[] = [
  { next: true, time: '14:30', end: '15:00', startsIn: 'in 25 min', title: 'Acme weekly sync', meta: '30 min · 4 people · Google Meet', joinUrl: 'https://meet.example.com/acme' },
  { time: '16:00', title: 'Design review', meta: '1 h · Room 2', joinUrl: 'https://meet.example.com/design' },
  { time: '17:30', title: 'Planning', meta: '30 min' },
]

const attention: AttentionItem[] = [
  { id: 'a', title: 'Choose the SSO provider', project: acme, question: 'Which provider should we use, Okta or Auth0?', asked: 'asked 12 min ago', onOpen: none, onRespond: none },
  { id: 'b', title: 'Fix the login redirect', project: { name: 'Billing', color: 'violet' }, question: 'Should I keep the old route?', asked: 'asked 2 min ago', onOpen: none, onRespond: none },
]

const tagged: AttentionItem[] = [
  { id: 't1', title: 'Run npm test?', kind: 'permission', project: acme, question: 'Claude wants to run a command.', asked: 'asked 1 min ago', onOpen: none, onRespond: none },
  { id: 't2', title: 'Choose the SSO provider', kind: 'question', project: { name: 'Playground · Claude session', color: 'green' }, question: 'Okta or Auth0?', asked: 'asked 5 min ago', onOpen: none, onRespond: none },
  { id: 't3', title: 'Fix the login redirect', kind: 'stopped', project: { name: 'Billing · General conversation', color: 'violet' }, question: 'Stopped: the helper restarted.', asked: 'asked 9 min ago', onOpen: none, onRespond: none },
]

const working: ClaudeWorkingItem[] = [
  { id: 'w1', title: 'Fix the login redirect', project: 'Acme portal', color: 'teal', running: '6 min', href: '#ds-claudeworkingpanel' },
  { id: 'w2', title: 'Plan the week', activity: 'replying', onOpen: none },
]

const code = 'const redirect = new URL(returnTo, window.location.origin).toString() // a long line of code that is wider than the bubble'
const log: ChatPanelMessage[] = [
  { from: 'you', time: '14:01', text: 'Add a note for Acme: ask about the invoice.' },
  { from: 'assistant', time: '14:01', text: 'Done.', filed: { client: 'Acme', text: 'Ask about the invoice' }, onUndo: none },
]
const toolLog: ChatPanelMessage[] = [
  { from: 'you', time: '14:01', text: 'Fix the login redirect.' },
  { from: 'tool', time: '14:02', text: 'Edited calc.py' },
  {
    from: 'claude',
    time: '14:02',
    text: (
      <>
        Fixed it. The change:
        <pre><code>{code}</code></pre>
      </>
    ),
  },
]
const longLog: ChatPanelMessage[] = Array.from({ length: 14 }, (_, i) => ({ from: i % 2 ? 'assistant' : 'you', time: `14:${String(i).padStart(2, '0')}`, text: i % 2 ? `Answer number ${i}.` : `Question number ${i}?` }))

/** The panel organisms of T03.09: agenda, attention, Claude working, chat and client notes, each in every state. */
export function PanelsGallery() {
  const [expanded, setExpanded] = useState(false)
  const [showAllAttention, setShowAllAttention] = useState(false)
  const [showAllWorking, setShowAllWorking] = useState(false)
  const [calls, setCalls] = useState('nothing yet')
  const [refreshing, setRefreshing] = useState(false)
  const [text, setText] = useState('')
  const [sent, setSent] = useState<string[]>([])
  const [editing, setEditing] = useState<number | undefined>()
  const many = Array.from({ length: 7 }, (_, i): AttentionItem => ({ id: `m${i}`, title: `Question ${i + 1} from Claude`, project: acme, question: 'Okta or Auth0?', onOpen: none, onRespond: none }))
  const manyWorking = Array.from({ length: 7 }, (_, i): ClaudeWorkingItem => ({ id: `mw${i}`, title: `Task ${i + 1}`, project: 'Acme portal', color: 'teal', running: `${i + 1} min`, onOpen: none }))

  return (
    <>
      <Section id="ds-agendapanel" title="AgendaPanel">
        <State label="Default: the next meeting as a callout, then the list; the source line is polite">
          <div className="ds-gallery__panel"><AgendaPanel meetings={meetings} source="Updated 14:02 · Google Calendar" onRefresh={none} /></div>
        </State>
        <State label={`Refresh (the icon spins while refreshing, aria-busy) · ${refreshing ? 'refreshing for 2 s' : 'idle'}`}>
          <div className="ds-gallery__panel">
            <AgendaPanel
              meetings={meetings.slice(1)}
              source="Updated 14:02 · Google Calendar"
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                setTimeout(() => setRefreshing(false), 2000)
              }}
            />
          </div>
        </State>
        <State label="Empty">
          <div className="ds-gallery__panel"><AgendaPanel meetings={[]} source="Updated 14:02 · Google Calendar" onRefresh={none} /></div>
        </State>
        <State label="Stale (alert icon on the source line)">
          <div className="ds-gallery__panel"><AgendaPanel meetings={meetings.slice(1)} state="stale" source="Could not refresh · showing 13:40" onRefresh={none} /></div>
        </State>
        <State label="Unavailable">
          <div className="ds-gallery__panel"><AgendaPanel meetings={[]} state="unavailable" source="Could not reach the calendar" onRefresh={none} /></div>
        </State>
        <State label="Not connected">
          <div className="ds-gallery__panel"><AgendaPanel meetings={[]} state="disconnected" onRefresh={none} /></div>
        </State>
        <State label="Loading (skeleton, busy)">
          <div className="ds-gallery__panel"><AgendaPanel meetings={[]} loading onRefresh={none} /></div>
        </State>
      </Section>

      <Section id="ds-attentionpanel" title="AttentionPanel">
        <State label={`Items: one Respond each, named Respond to ‹title›; the title opens the drawer · last call: ${calls}`}>
          <div className="ds-gallery__panel">
            <AttentionPanel
              items={attention.map((it) => ({ ...it, onOpen: () => setCalls(`onOpen ${it.id}`), onRespond: () => setCalls(`onRespond ${it.id}`) }))}
            />
          </div>
        </State>
        <State label="One">
          <div className="ds-gallery__panel"><AttentionPanel items={attention.slice(0, 1)} pulse /></div>
        </State>
        <State label="Empty">
          <div className="ds-gallery__panel"><AttentionPanel items={[]} /></div>
        </State>
        <State label="Many: five shown, then Show N more">
          <div className="ds-gallery__panel"><AttentionPanel items={many} showAll={showAllAttention} onShowAll={() => setShowAllAttention(true)} /></div>
        </State>
        <State label="Long question (2,000 characters): cut to four lines, Show all expands it">
          <div className="ds-gallery__panel">
            <AttentionPanel
              items={[{ id: 'long', title: 'Decide the cut-over date', project: acme, question: longQuestion, long: true, expanded, onToggle: () => setExpanded(!expanded), onOpen: none, onRespond: none }]}
            />
          </div>
        </State>
        <State label="v2 tags: Permission, Question and Stopped, a session without a task (owner line C-HOME-4), countLabel (C-HOME-2)">
          <div className="ds-gallery__panel"><AttentionPanel items={tagged} countLabel="3 waiting" /></div>
        </State>
        <State label="Loading">
          <div className="ds-gallery__panel"><AttentionPanel items={[]} loading /></div>
        </State>
      </Section>

      <Section id="ds-claudeworkingpanel" title="ClaudeWorkingPanel">
        <State label="Rows: a link or a button, named ‹title›, ‹project› · running N min; a general task reads General task · replying">
          <div className="ds-gallery__panel"><ClaudeWorkingPanel items={working} pulse /></div>
        </State>
        <State label="Empty (the panel stays so the layout does not jump)">
          <div className="ds-gallery__panel"><ClaudeWorkingPanel items={[]} /></div>
        </State>
        <State label="Many: five shown, then Show N more">
          <div className="ds-gallery__panel"><ClaudeWorkingPanel items={manyWorking} showAll={showAllWorking} onShowAll={() => setShowAllWorking(true)} /></div>
        </State>
        <State label="Loading">
          <div className="ds-gallery__panel"><ClaudeWorkingPanel items={[]} loading /></div>
        </State>
      </Section>

      <Section id="ds-chatpanel" title="ChatPanel">
        <State label={`Live composer: type a, Shift+Enter, b, Enter · sent: ${sent.length ? JSON.stringify(sent[sent.length - 1]) : 'nothing yet'}`}>
          <div className="ds-gallery__chat">
            <ChatPanel
              inputId="ds-chat-live"
              title="Assistant"
              description="Tell me what happened this week and I will file it."
              messages={[...log, ...sent.map((t): ChatPanelMessage => ({ from: 'you', text: t }))]}
              placeholder="Tell me what happened with a client"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onSend={() => {
                setSent([...sent, text])
                setText('')
              }}
            />
          </div>
        </State>
        <State label="Empty log">
          <div className="ds-gallery__chat"><ChatPanel inputId="ds-chat-empty" messages={[]} emptyText="Tell me what happened this week." value="" onChange={none} /></div>
        </State>
        <State label="Replying (Claude: the composer is disabled and the line shows at the end of the log)">
          <div className="ds-gallery__chat"><ChatPanel inputId="ds-chat-busy" title="Claude" messages={toolLog.slice(0, 1)} busy value="" onChange={none} /></div>
        </State>
        <State label="Not sent, with Try again">
          <div className="ds-gallery__chat">
            <ChatPanel inputId="ds-chat-failed" messages={[{ from: 'you', time: '14:05', text: 'Add a note for Globex: send the quote.', failed: true, onRetry: none }]} value="Add a note for Globex: send the quote." onChange={none} />
          </div>
        </State>
        <State label="Long log (scrolls inside, newest at the bottom)">
          <div className="ds-gallery__chat"><ChatPanel inputId="ds-chat-long" messages={longLog} value="" onChange={none} /></div>
        </State>
        <State label="Read-only (a project task's transcript): no composer; a bubble that holds code is a focusable, named region and scrolls with the arrow keys">
          <div className="ds-gallery__chat ds-gallery__chat--narrow"><ChatPanel inputId="ds-chat-readonly" title="Claude" messages={toolLog} readOnly /></div>
        </State>
      </Section>

      <Section id="ds-clientnotes" title="ClientNotes">
        <State label="With notes (Edit shows on hover and keyboard focus, always on touch)">
          <div className="ds-gallery__grid-notes">
            <ClientNotes
              client="Acme"
              notes={[
                { text: 'Asked about the invoice for September', date: 'Fri, Oct 16', onEdit: () => setEditing(0) },
                { text: 'Wants the report on Mondays', date: 'Mon, Oct 19', onEdit: none },
              ]}
              editingIndex={editing}
              editor={
                <>
                  <TextArea aria-label="Edit note" defaultValue="Asked about the invoice for September" rows={2} />
                  <button type="button" className="cc-link small cc-focus" onClick={() => setEditing(undefined)}>Cancel</button>
                </>
              }
            />
            <ClientNotes client="Globex" notes={[]} />
          </div>
        </State>
        <State label="Editing (the note is swapped for the editor)">
          <div className="ds-gallery__grid-notes">
            <ClientNotes client="Initech" notes={[{ text: 'Send the quote', date: 'Tue, Oct 20' }, { text: 'Call back', date: 'Wed, Oct 21' }]} editingIndex={0} editor={<TextArea aria-label="Edit note: Send the quote" defaultValue="Send the quote" rows={2} />} />
          </div>
        </State>
        <State label="Many and a long note (wraps)">
          <div className="ds-gallery__grid-notes">
            <ClientNotes
              client="Umbrella Corporation Europe"
              notes={[
                ...Array.from({ length: 6 }, (_, i) => ({ text: `Follow-up number ${i + 1}`, date: 'Thu, Oct 22' })),
                { text: 'The legal team asked us to confirm in writing that the old login stays available until the cut-over date and that every customer receives a reminder two weeks before that day.', date: 'Fri, Oct 23' },
              ]}
            />
          </div>
        </State>
        <State label="Read-only (no Edit buttons)">
          <div className="ds-gallery__grid-notes">
            <ClientNotes client="Hooli" readOnly notes={[{ text: 'Renewal in November', date: 'Fri, Oct 16' }]} />
          </div>
        </State>
      </Section>
    </>
  )
}
