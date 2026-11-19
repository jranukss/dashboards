import { Choice } from '../atoms/Choice'
import { Prose } from '../atoms/Prose'
import { SessionBadge, type SessionState } from '../atoms/SessionBadge'
import { TextInput } from '../atoms/TextInput'
import { CodeBlock } from '../molecules/CodeBlock'
import { Section, State } from './parts'

const states: SessionState[] = ['working', 'waiting', 'idle', 'stopped']
const longWord = 'x'.repeat(300)
const longLines = `const reply = await askClaude({ project: 'acme-portal', task: 'Fix the login redirect', context: ['src/auth/login.ts', 'src/auth/redirect.ts', 'src/auth/session.ts'] })\nconsole.log(reply.summary)`
const manyLines = Array.from({ length: 40 }, (_, i) => `line ${i + 1}: const value${i + 1} = compute(${i + 1})`).join('\n')
const termColours = ['bg', 'fg', 'cursor', 'selection', 'selection-fg', 'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].concat(
  ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].map((c) => `bright-${c}`),
)
const none = () => {}

/** The T16.01 session atoms: Choice, SessionBadge, Prose, CodeBlock, and the term-* colours. */
export function SessionAtomsGallery() {
  return (
    <Section id="ds-session-atoms" title="Session atoms">
      <State label="Choice, radio group: default, selected, disabled (hover and focus: point at or Tab to a row)">
        <div className="ds-gallery__stack">
          <Choice type="radio" name="ds-choice-r" value="a" label="Keep the current branch" description="Claude keeps working where it is." />
          <Choice type="radio" name="ds-choice-r" value="b" label="Start a new branch" description="Claude creates a branch first." defaultChecked />
          <Choice type="radio" name="ds-choice-r" value="c" label="Ask me later" description="Not available while Claude works." disabled />
        </div>
      </State>
      <State label="Choice, checkbox: one sentence of help; selected; disabled">
        <div className="ds-gallery__stack">
          <Choice type="checkbox" label="Start a Claude session for this task" description="Claude starts as soon as the task is saved." />
          <Choice type="checkbox" label="Also open the folder" defaultChecked />
          <Choice type="checkbox" label="Notify me" description="Off in this project." disabled />
        </div>
      </State>
      <State label="Choice, long label and description; with children below the row (Other)">
        <div className="ds-gallery__stack">
          <Choice
            type="radio"
            name="ds-choice-long"
            value="long"
            label={`A very long label that wraps onto several lines and ${longWord.slice(0, 80)}`}
            description={`A long description that also wraps, with a path src/features/claude/components/session/very/deep/folder/file.ts and ${longWord}`}
          />
          <Choice type="radio" name="ds-choice-long" value="other" label="Other" defaultChecked>
            <TextInput aria-label="Other answer" placeholder="Type your answer" />
          </Choice>
        </div>
      </State>
      <State label="SessionBadge: working, waiting, idle, stopped">
        {states.map((s) => <SessionBadge key={s} state={s} />)}
      </State>
      <State label="SessionBadge with pulse (three pulses; none under reduced motion)">
        <SessionBadge state="working" pulse />
        <SessionBadge state="waiting" pulse />
      </State>
      <State label="Prose: headings, lists, links, inline code, quote, rule">
        <Prose className="ds-gallery__prose">
          <h2>Heading two</h2>
          <p>Claude's text with a <a href="https://example.com/docs">link</a> and <code>inline code</code> in a paragraph.</p>
          <h3>Heading three</h3>
          <ul><li>First item</li><li>Second item</li></ul>
          <ol><li>Step one</li><li>Step two</li></ol>
          <blockquote>A quoted line.</blockquote>
          <hr />
          <p>After the rule.</p>
        </Prose>
      </State>
      <State label="Prose: a table in its scroll region">
        <Prose className="ds-gallery__prose">
          <div tabIndex={0} role="region" aria-label="Table; use arrow keys to scroll">
            <table>
              <thead><tr><th>File</th><th>Change</th><th>Lines</th><th>Owner</th></tr></thead>
              <tbody>
                <tr><td>src/auth/login.ts</td><td>Fix the redirect after sign in when the return path has a query</td><td>12</td><td>Acme portal</td></tr>
                <tr><td>src/auth/session.ts</td><td>Keep the session on refresh</td><td>4</td><td>Acme portal</td></tr>
              </tbody>
            </table>
          </div>
        </Prose>
      </State>
      <State label="Prose: a 300-character unbroken word">
        <Prose className="ds-gallery__prose"><p>{longWord}</p></Prose>
      </State>
      <State label="CodeBlock: default (Copy writes the code; paste it into the field below)">
        <div className="ds-gallery__stack">
          <CodeBlock language="ts" code={`export function add(a: number, b: number) {\n  return a + b\n}`} />
          <TextInput aria-label="Paste the copied code here" placeholder="Paste here" onChange={none} />
        </div>
      </State>
      <State label="CodeBlock: long lines (scroll sideways inside)">
        <div className="ds-gallery__stack">
          <CodeBlock language="js" code={longLines} />
        </div>
      </State>
      <State label="CodeBlock: long block (max 360px, scrolls); no language">
        <div className="ds-gallery__stack">
          <CodeBlock code={manyLines} />
        </div>
      </State>
      <State label="term-* colours (the terminal's 21 colours, light and dark)">
        <ul className="ds-gallery__grid ds-gallery__grid--full" aria-label="Terminal colours">
          {termColours.map((n) => (
            <li key={n} className="ds-gallery__swatch">
              <span className="ds-gallery__chip" style={{ background: `var(--term-${n})` }} />
              <code className="mono-sm">--term-{n}</code>
            </li>
          ))}
        </ul>
      </State>
    </Section>
  )
}
