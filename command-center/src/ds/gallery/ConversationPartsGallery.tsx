import { Button } from '../atoms/Button'
import { ActivityGroup, type ActivityItem } from '../molecules/ActivityGroup'
import { ChatMessage } from '../molecules/ChatMessage'
import { SessionNote } from '../molecules/SessionNote'
import { SessionRow } from '../molecules/SessionRow'
import { Section, State } from './parts'

const none = () => {}
const longOutput = Array.from({ length: 40 }, (_, i) => `line ${i + 1}: PASS src/features/claude/components/session/file${i}.test.tsx (${i + 3} ms)`).join('\n')
const done: ActivityItem[] = [
  { kind: 'read', label: 'Read calc.py' },
  { kind: 'edit', label: 'Edited calc.py', detail: '--- a/calc.py\n+++ b/calc.py\n-    return a - b\n+    return a + b' },
  { kind: 'run', label: 'Ran npm test', detail: 'PASS 12 tests' },
  { kind: 'search', label: 'Searched for "add"' },
]
const failed: ActivityItem[] = [...done.slice(0, 3), { kind: 'run', label: 'Ran npm run lint', state: 'failed', detail: 'error: unused variable' }]
const running: ActivityItem[] = [...done.slice(0, 3), { kind: 'edit', label: 'Editing calc.py', state: 'running' }]
const thinking: ActivityItem[] = [{ kind: 'think', label: 'Thought for 8 s', detail: 'The redirect drops the query string, so the test fails.' }, ...done.slice(0, 2)]
const longLabel: ActivityItem[] = [{ kind: 'run', label: `Ran ${'a-very-long-command-argument-'.repeat(8)}`, detail: 'PASS' }]
const fifty: ActivityItem[] = Array.from({ length: 50 }, (_, i) => ({ kind: 'run', label: `Ran step ${i + 1}`, ...(i === 0 ? { detail: longOutput } : {}) }))

const owner = { label: 'Playground', color: 'teal' }
const longTitle = `Fix the login copy ${'and keep every caller working '.repeat(7)}`

/** The T16.07 conversation parts: ActivityGroup, SessionNote, SessionRow and the ChatMessage variants. */
export function ConversationPartsGallery() {
  return (
    <Section id="ds-conversation-parts" title="Conversation parts">
      <State label="ActivityGroup: collapsed done (4 steps), running (shows the step), failed (4 steps, 1 failed)">
        <div className="ds-gallery__stack">
          <ActivityGroup items={done} time="10:42" />
          <ActivityGroup items={running} />
          <ActivityGroup items={failed} />
        </div>
      </State>
      <State label="ActivityGroup: expanded, with one row's output open">
        <div className="ds-gallery__stack">
          <ActivityGroup items={done} defaultOpen />
          <ActivityGroup items={done.map((it, i) => (i === 2 ? { ...it, open: true } : it))} defaultOpen />
        </div>
      </State>
      <State label="ActivityGroup: a thinking row (hidden by default) and a long label (ellipsis)">
        <div className="ds-gallery__stack">
          <ActivityGroup items={thinking} defaultOpen />
          <ActivityGroup items={longLabel} defaultOpen />
        </div>
      </State>
      <State label="ActivityGroup: 50 rows and 40 lines of output">
        <div className="ds-gallery__stack">
          <ActivityGroup items={fifty.map((it, i) => (i === 0 ? { ...it, open: true } : it))} defaultOpen />
        </div>
      </State>
      <State label="SessionNote: result, divider, stopped (you, helper stopped, helper restarted, project archived), info">
        <div className="ds-gallery__stack">
          <SessionNote kind="result">Worked for 2 min 14 s</SessionNote>
          <SessionNote kind="divider">Earlier in this conversation</SessionNote>
          <SessionNote kind="stopped">Stopped by you. Send a message to continue.</SessionNote>
          <SessionNote kind="stopped">Stopped when the background helper was stopped. Send a message to continue.</SessionNote>
          <SessionNote kind="stopped">Stopped because the background helper restarted. Send a message to continue.</SessionNote>
          <SessionNote kind="stopped">Stopped when the project was archived. Send a message to continue.</SessionNote>
          <SessionNote kind="info">Switched to the terminal</SessionNote>
        </div>
      </State>
      <State label="SessionNote: error with Try again, error without it (stopped mid-turn, usage limit)">
        <div className="ds-gallery__stack">
          <SessionNote kind="error" action={<Button size="sm" variant="ghost" icon="refresh" onClick={none}>Try again</Button>}>
            {"Couldn't send: the background helper is not running."}
          </SessionNote>
          <SessionNote kind="error">Claude stopped with an error: the build failed. Send a message to continue.</SessionNote>
          <SessionNote kind="error" title="Usage limit" hint="Claude's own words.">{"Claude stopped: you've hit your usage limit. It doesn't retry on its own."}</SessionNote>
        </div>
      </State>
      <State label="SessionRow: working, waiting, idle, stopped (links, with owner)">
        <ul className="cc-srow-list ds-gallery__stack">
          <li><SessionRow title="Fix login copy" state="working" owner={owner} line="Editing calc.py" time="now" view="chat" href="#ds-conversation-parts" /></li>
          <li><SessionRow title="Fix login copy" state="waiting" owner={owner} line="Run `npm test`?" time="2 min" view="chat" href="#ds-conversation-parts" /></li>
          <li><SessionRow title="Refactor the board" state="idle" owner={owner} line="Done. The tests pass." time="Nov 17" view="terminal" href="#ds-conversation-parts" /></li>
          <li><SessionRow title="Summarise the notes" state="stopped" owner={{ label: 'General conversation' }} line="Stopped by you." time="3 h" view="chat" href="#ds-conversation-parts" /></li>
        </ul>
      </State>
      <State label="SessionRow: no owner, no line (button), and a 200-character title and line (clamped to two lines)">
        <ul className="cc-srow-list ds-gallery__stack">
          <li><SessionRow title="Quick question" state="idle" onOpen={none} /></li>
          <li><SessionRow title={longTitle} state="waiting" owner={owner} line={`Which of these ${'long options '.repeat(14)}?`} time="2 min" view="terminal" onOpen={none} /></li>
        </ul>
      </State>
      <State label="ChatMessage: you (unchanged), plain with markdown, plain streaming">
        <div className="ds-gallery__stack">
          <ChatMessage from="you" time="10:41">Fix the login redirect.</ChatMessage>
          <ChatMessage from="claude" variant="plain" time="10:42">
            <p>The redirect dropped the <code>?next=</code> query string. I kept it and added a test.</p>
            <ul>
              <li>Changed <code>src/auth/redirect.ts</code></li>
              <li>
                Added <code>redirect.test.ts</code>
                <ul>
                  <li>Covers the query string</li>
                </ul>
              </li>
            </ul>
            <ol>
              <li>Run the tests</li>
              <li>Review the diff</li>
            </ol>
          </ChatMessage>
          <ChatMessage from="claude" variant="plain" streaming time="10:43">
            <p>Now checking the other callers of the redirect helper</p>
          </ChatMessage>
        </div>
      </State>
    </Section>
  )
}
