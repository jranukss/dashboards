import { useState } from 'react'
import { ChatMessage } from '../molecules/ChatMessage'
import type { MenuItem } from '../molecules/Menu'
import { TaskCard } from '../molecules/TaskCard'
import { Toast } from '../molecules/Toast'
import { Section, State } from './parts'

const none = () => {}
const acme = { name: 'Acme portal', color: 'teal' }
const longTitle = 'Migrate every customer account to the new single sign-on provider and keep the old login working until the cut-over date is agreed with the support team'
const title180 = "Migrate every customer account to the new single sign-on provider and keep the old login working until the cut-over date is agreed with the support team and the sales and IT teams."
const question2000 = "Should the old login stay available for customers who have not moved yet, or should we switch it off? ".repeat(20).slice(0, 2000)
const longQuestion = 'Should the old login stay available for customers who have not moved yet, or should we switch it off on the cut-over date and send everyone a reminder by email two weeks before that day?'

const wideCode = "npx playwright test --grep @drag --project=chromium --reporter=line --workers=1 --retries=0 --timeout=60000 --max-failures=1 tests/e2e/board.spec.ts"

/** The card molecules of T03.06: a task card, a chat message and a toast, each in every state. */
export function CardMoleculesGallery() {
  const [log, setLog] = useState('nothing yet')
  const move = (what: string): MenuItem => ({ label: what, onSelect: () => setLog(`onMove called: ${what}`) })
  const moveMenu: MenuItem[] = [
    { heading: 'Move' },
    move('Move to top'),
    move('Move up'),
    move('Move down'),
    move('Move to bottom'),
    { separator: true },
    { heading: 'Move to' },
    move('Move to In review'),
  ]
  const grip = () => setLog('onGripKeyDown called (a keyboard drag starts)')

  return (
    <>
      <Section id="ds-taskcard" title="TaskCard">
        <State label={`Default, hover (raised) and focus (a ring around the whole card). Tab goes title, grip, action. Enter on the grip opens the Move menu, Space starts a drag · last call: ${log}`}>
          <div className="ds-gallery__cards">
            <TaskCard title="Send the proposal to Acme" status="progress" due="Oct 24" priority="medium" action="open" onOpen={() => setLog('onOpen called')} onAction={() => setLog('onAction called')} onGripKeyDown={grip} moveMenu={moveMenu} />
            <TaskCard title="Write the migration plan" status="pending" project={acme} priority="low" action="start" onOpen={none} onAction={none} onGripKeyDown={grip} moveMenu={moveMenu} />
          </div>
        </State>
        <State label="Move menu open">
          <div className="ds-gallery__cards ds-gallery__cards--menu">
            <TaskCard title="Review the billing PR" status="review" due="Oct 22" priority="high" onOpen={none} moveMenu={moveMenu} moveMenuOpen />
          </div>
        </State>
        <State label="Dragging (raised; the app draws the placeholder)">
          <div className="ds-gallery__cards">
            <TaskCard dragging title="Review the billing PR" status="review" due="Oct 22" priority="high" onOpen={none} />
          </div>
        </State>
        <State label="Live working: Claude is on it (steady dot; it pulses 3 times only on a change)">
          <div className="ds-gallery__cards">
            <TaskCard title="Fix the login redirect" status="progress" claude live="Editing the login form" project={acme} action="open" onOpen={none} onAction={none} />
          </div>
        </State>
        <State label="Live waiting: Claude asks, the question shows and Respond is the primary action">
          <div className="ds-gallery__cards">
            <TaskCard title="Choose the SSO provider" status="waiting" claude live="Waiting for you" question="Which provider should we use, Okta or Auth0?" project={acme} priority="high" action="respond" onOpen={none} onAction={none} />
          </div>
        </State>
        <State label="Launch pending (desktop app is opening it; no action yet)">
          <div className="ds-gallery__cards">
            <TaskCard title="Draft the release notes" status="progress" claude live="Launching in the desktop app" liveTone="idle" onOpen={none} />
          </div>
        </State>
        <State label="Launch over 2 minutes: Try again">
          <div className="ds-gallery__cards">
            <TaskCard title="Draft the release notes" status="progress" claude live="Still waiting for the desktop app" liveTone="idle" action="retry" onOpen={none} onAction={none} />
          </div>
        </State>
        <State label="Start failed (red with an alert icon)">
          <div className="ds-gallery__cards">
            <TaskCard title="Draft the release notes" status="pending" live="Could not start Claude" liveTone="error" action="retry" onOpen={none} onAction={none} />
          </div>
        </State>
        <State label="Overdue: the date is red with an alert icon and the word late, and the name says late">
          <div className="ds-gallery__cards">
            <TaskCard title="Fix the login redirect" status="waiting" due="Oct 19" dueState="late" dueLate="2 d late" project={acme} priority="high" action="respond" onOpen={none} onAction={none} />
          </div>
        </State>
        <State label="Action loading (busy; clicks ignored)">
          <div className="ds-gallery__cards">
            <TaskCard title="Write the migration plan" status="pending" action="start" actionLoading onOpen={none} />
          </div>
        </State>
        <State label="Read-only (archived board): no grip, no action, surface-2">
          <div className="ds-gallery__cards">
            <TaskCard readOnly title="Ship the first release" status="done" project={acme} due="Oct 10" priority="medium" action="open" onOpen={none} />
          </div>
        </State>
        <State label="Loading (skeleton, busy)">
          <div className="ds-gallery__cards">
            <TaskCard loading title="" />
          </div>
        </State>
        <State label="Overflow: the title and the question stop at 3 lines with an ellipsis (the whole text is in the drawer and the name)">
          <div className="ds-gallery__cards">
            <TaskCard title={longTitle} status="waiting" claude live="Waiting for you" question={longQuestion} project={{ name: 'Acme customer portal and billing', color: 'violet' }} due="Oct 19" dueState="late" dueLate="2 d late" priority="high" action="respond" onOpen={none} onAction={none} onGripKeyDown={grip} moveMenu={moveMenu} />
          </div>
        </State>
        <State label="TR-006 long text: a 180-character title and a 2,000-character question each stop at 3 lines with an ellipsis; the full text is in the name and the title tooltip">
          <div className="ds-gallery__cards">
            <TaskCard title={title180} status="waiting" claude live="Waiting for you" question={question2000} project={acme} due="Oct 19" dueState="late" dueLate="2 d late" priority="high" action="respond" onOpen={none} onAction={none} />
          </div>
        </State>
      </Section>

      <Section id="ds-chatmessage" title="ChatMessage">
        <State label="You (right) and Assistant (left); each is read as the sender, then said:, then the text">
          <div className="ds-gallery__chat">
            <ChatMessage from="you" time="14:01">Add a note for Acme: ask about the invoice.</ChatMessage>
            <ChatMessage from="assistant" time="14:01">Done. I filed it under Acme.</ChatMessage>
          </div>
        </State>
        <State label="Claude, a tool step (one quiet line) and Claude's final message">
          <div className="ds-gallery__chat">
            <ChatMessage from="claude" time="14:02">I fixed the redirect and ran the tests.</ChatMessage>
            <ChatMessage from="tool" time="14:02">Edited calc.py</ChatMessage>
            <ChatMessage from="claude" time="14:03" final>All done. The login now returns to the page you came from.</ChatMessage>
          </div>
        </State>
        <State label={`Receipt (green, Undo is named Undo: the note) · ${log}`}>
          <div className="ds-gallery__chat">
            <ChatMessage from="assistant" time="14:01" filed={{ client: 'Acme', text: 'Ask about the invoice' }} onUndo={() => setLog('onUndo called')}>Filed.</ChatMessage>
          </div>
        </State>
        <State label="Undone receipt (no Undo)">
          <div className="ds-gallery__chat">
            <ChatMessage from="assistant" time="14:01" filed={{ client: 'Acme', text: 'Ask about the invoice' }} undone>Filed.</ChatMessage>
          </div>
        </State>
        <State label="Not sent, with Try again">
          <div className="ds-gallery__chat">
            <ChatMessage from="you" time="14:05" failed onRetry={() => setLog('onRetry called')}>Add a note for Globex: send the quote.</ChatMessage>
          </div>
        </State>
        <State label="Overflow: long text wraps and code scrolls inside the bubble (a bubble that holds code is a focusable, named region, so keys can scroll it)">
          <div className="ds-gallery__chat ds-gallery__chat--narrow">
            <ChatMessage from="claude" time="14:06">
              Here is the whole plan in one very long sentence that keeps going so that the bubble has to wrap it onto several lines without growing past its column.
              <pre><code>{'const redirect = new URL(returnTo, window.location.origin).toString() // a long line of code'}</code></pre>
            </ChatMessage>
          </div>
        </State>
        <State label="TR-006 wide code block: Tab to the bubble (a region named for the sender), then the arrow keys scroll it; scrollable forces the same for other content">
          <div className="ds-gallery__chat ds-gallery__chat--narrow">
            <ChatMessage from="assistant" time="14:07">
              Run this once:
              <pre><code>{wideCode}</code></pre>
            </ChatMessage>
            <ChatMessage from="you" time="14:07" scrollable>A plain message forced to be a scroll region.</ChatMessage>
          </div>
        </State>
      </Section>

      <Section id="ds-toast" title="Toast">
        <State label="Success (role status)">
          <Toast onClose={none}>Task moved to Done.</Toast>
        </State>
        <State label="Info (role status)">
          <Toast tone="info" onClose={none}>Calendar refreshed.</Toast>
        </State>
        <State label="Warning, its action is primary (role alert)">
          <Toast tone="warning" action="Respond" onAction={none} onClose={none}>Claude needs an answer in Acme portal.</Toast>
        </State>
        <State label="With action: Undo and its key (Ctrl Z)">
          <Toast action="Undo" shortcut="Ctrl Z" onAction={none} onClose={none}>Task deleted.</Toast>
        </State>
        <State label="Without Close (onClose null)">
          <Toast tone="info" onClose={null}>Saved.</Toast>
        </State>
        <State label="Overflow: a long text wraps inside 520 px">
          <Toast action="View" onAction={none} onClose={none}>
            Claude finished the migration plan for the customer portal single sign-on rewrite and filed the follow-up tasks under three different projects, so check each board before you start.
          </Toast>
        </State>
      </Section>
    </>
  )
}
