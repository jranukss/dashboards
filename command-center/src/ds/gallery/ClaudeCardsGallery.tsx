import { useState } from 'react'
import { Prose } from '../atoms/Prose'
import { PermissionCard, type PermissionCardProps } from '../organisms/PermissionCard'
import { QuestionCard, type QuestionAnswer, type QuestionItem } from '../organisms/QuestionCard'
import { Section, State } from './parts'

const none = () => {}
const scope = "this folder's local Claude settings"
const command: PermissionCardProps = { kind: 'command', title: 'Claude wants to run a command', what: 'Run `npm test`?', tool: 'Bash', code: 'npm test', rule: 'npm test', ruleScope: scope, onAllow: none, onAlways: none, onDeny: none }
const longCommand = `cd src/features/claude && npm run build -- --config ${'very-long-option-value-'.repeat(8)} && npm test -- --reporter=verbose --coverage --run src/features/claude/components/session/very/deep/folder/file.test.tsx`
const diffLines = Array.from({ length: 60 }, (_, i) =>
  i % 3 === 1
    ? { t: 'del' as const, n: i + 1, text: `    const total${i} = items.reduce((sum, item) => sum - item.price * item.quantity, 0) // old calculation that wraps far beyond the card` }
    : i % 3 === 2
      ? { t: 'add' as const, n: i + 1, text: `    const total${i} = items.reduce((sum, item) => sum + item.price * item.quantity, 0) // new calculation that wraps far beyond the card` }
      : { t: 'ctx' as const, n: i + 1, text: `function step${i}(items) {` },
)
const edit: PermissionCardProps = {
  kind: 'edit',
  title: 'Claude wants to edit a file',
  what: 'Edit `calc.py`?',
  tool: 'Edit',
  diff: { file: 'src/calc.py', added: 1, removed: 1, lines: diffLines.slice(0, 3) },
  onAllow: none,
  onDeny: none,
}
const planText = (
  <Prose>
    <h2>Fix the login redirect</h2>
    <ol>
      <li>Read <code>src/auth/redirect.ts</code> and the tests next to it.</li>
      <li>Keep the return path when it has a query string.</li>
      <li>Add a test for the case that failed.</li>
    </ol>
    <h3>Risks</h3>
    <ul><li>The session cookie is renamed in <code>session.ts</code>.</li></ul>
  </Prose>
)
const longPlan = (
  <Prose>
    <h2>A long plan</h2>
    {Array.from({ length: 12 }, (_, i) => (
      <p key={i}>{`Step ${i + 1}: change the module in src/features/claude/components/session/very/deep/folder/file${i}.ts and keep every caller working until the migration is done.`}</p>
    ))}
    <p>{'x'.repeat(200)}</p>
  </Prose>
)
const plan: PermissionCardProps = { kind: 'plan', title: 'Claude has a plan', what: 'Claude has a plan', onAllow: none, onAllowAsk: none, onDeny: none }

const one: QuestionItem[] = [
  { id: 'a', header: 'Branch', question: 'Which branch should Claude use?', options: [{ label: 'main', description: 'The default branch.' }, { label: 'develop', description: 'The integration branch.' }] },
]
const four: QuestionItem[] = [
  ...one,
  { id: 'b', header: 'Checks', question: 'Which checks should run before it finishes?', multi: true, options: [{ label: 'Lint' }, { label: 'Unit tests', description: 'About a minute.' }, { label: 'End to end tests', description: 'Several minutes.' }] },
  { id: 'c', header: 'Style', question: 'How should Claude name the new files?', options: [{ label: 'kebab-case' }, { label: 'camelCase' }] },
  { id: 'd', header: 'Scope', question: 'Which folders may Claude change?', multi: true, options: [{ label: 'src' }, { label: 'tests' }, { label: 'docs', description: 'Only the guides.' }] },
]

function Live({ questions, initial = {}, ...rest }: { questions: QuestionItem[]; initial?: Record<string, QuestionAnswer> } & Partial<Parameters<typeof QuestionCard>[0]>) {
  const [answers, setAnswers] = useState(initial)
  return <QuestionCard {...rest} questions={questions} answers={answers} onChange={(id, a) => setAnswers((s) => ({ ...s, [id]: a }))} onSubmit={none} />
}

/** The T16.08 Claude cards: PermissionCard (every kind, the plan card, the receipts) and QuestionCard. */
export function ClaudeCardsGallery() {
  return (
    <Section id="ds-claude-cards" title="Claude cards">
      <State label="PermissionCard, command: pending with a rule (Allow once, Always allow, Deny, note)">
        <PermissionCard {...command} />
      </State>
      <State label="PermissionCard, command: no rule (no Always allow)">
        <PermissionCard {...command} rule={undefined} title="Claude wants to run a command (no rule)" />
      </State>
      <State label="PermissionCard, command: note open">
        <PermissionCard {...command} title="Claude wants to run a command (note)" noteOpen note="Use pnpm instead" onNoteChange={none} />
      </State>
      <State label="PermissionCard, command: a long command (wraps and scrolls inside)">
        <PermissionCard {...command} title="Claude wants to run a command (long)" code={longCommand} />
      </State>
      <State label="PermissionCard, edit with a diff">
        <PermissionCard {...edit} rule="edits to calc.py" ruleScope={scope} onAlways={none} />
      </State>
      <State label="PermissionCard, edit with a 60-line diff of long lines (scrolls inside both ways)">
        <PermissionCard {...edit} title="Claude wants to edit a file (long diff)" diff={{ file: 'src/checkout/totals.ts', added: 20, removed: 20, lines: diffLines }} />
      </State>
      <State label="PermissionCard, read">
        <PermissionCard kind="read" title="Claude wants to read a file" what="Read `.env.example`?" tool="Read" path="C:/projects/acme-portal/.env.example" onAllow={none} onDeny={none} />
      </State>
      <State label="PermissionCard, web">
        <PermissionCard kind="web" title="Claude wants to open a web page" what="Open `docs.example.com`?" tool="WebFetch" summary="https://docs.example.com/guide/login-redirects" onAllow={none} onDeny={none} />
      </State>
      <State label="PermissionCard, other tool">
        <PermissionCard kind="other" title="Claude wants to use Notebook edit" what="Use Notebook edit?" tool="NotebookEdit" summary="Change cell 3 of analysis.ipynb." onAllow={none} onDeny={none} />
      </State>
      <State label="PermissionCard: busy, then disabled (the helper is unreachable)">
        <div className="ds-gallery__stack">
          <PermissionCard {...command} title="Claude wants to run a command (busy)" busy />
          <PermissionCard {...command} title="Claude wants to run a command (helper stopped)" disabled summary="The background helper is not running, so Claude cannot be answered yet." />
        </div>
      </State>
      <State label="PermissionCard, docked above the composer (raised, scrolls inside)">
        <PermissionCard {...edit} title="Claude wants to edit a file (docked)" docked diff={{ file: 'src/checkout/totals.ts', added: 20, removed: 20, lines: diffLines }} />
      </State>
      <State label="PermissionCard receipts: allowed, always, denied with a note, cancelled, lost, unreadable">
        <div className="ds-gallery__stack">
          <PermissionCard {...command} state="allowed" time="10:42" />
          <PermissionCard {...command} state="always" time="10:42" />
          <PermissionCard {...command} state="denied" note="Use pnpm instead" time="10:42" />
          <PermissionCard {...command} state="cancelled" />
          <PermissionCard {...command} state="lost" />
          <PermissionCard {...command} state="unreadable" />
        </div>
      </State>
      <State label="PermissionCard, plan: pending (Start with Accept edits, Start and ask before edits, Keep planning)">
        <PermissionCard {...plan}>{planText}</PermissionCard>
      </State>
      <State label="PermissionCard, plan: a long plan (the body scrolls with the card)">
        <PermissionCard {...plan} title="Claude has a plan (long)" docked>{longPlan}</PermissionCard>
      </State>
      <State label="PermissionCard, plan receipts: approved, kept planning">
        <div className="ds-gallery__stack">
          <PermissionCard {...plan} state="allowed" />
          <PermissionCard {...plan} state="denied" note="Split step 2" />
        </div>
      </State>
      <State label="QuestionCard: one single-select question, nothing answered">
        <Live questions={one} />
      </State>
      <State label="QuestionCard: four questions, three answered (Send answers stays off)">
        <Live
          questions={four}
          docked
          initial={{ a: { values: ['main'], other: null }, b: { values: ['Lint', 'Unit tests'], other: null }, c: { values: ['kebab-case'], other: null } }}
        />
      </State>
      <State label="QuestionCard: Other with text; all answered (Send answers on)">
        <Live questions={four} title="Claude has 4 questions (all answered)" initial={{ a: { values: [], other: 'release/2.0' }, b: { values: ['Lint'], other: 'Types' }, c: { values: ['camelCase'], other: null }, d: { values: ['src'], other: null } }} />
      </State>
      <State label="QuestionCard: busy">
        <Live questions={one} busy title="Claude has a question (busy)" initial={{ a: { values: ['main'], other: null } }} />
      </State>
      <State label="QuestionCard receipts: answered, cancelled, lost">
        <div className="ds-gallery__stack">
          <QuestionCard questions={four} state="answered" time="10:42" answers={{ a: { values: ['main'], other: null }, b: { values: ['Lint'], other: 'Types' }, c: { values: ['camelCase'], other: null }, d: { values: ['src', 'tests'], other: null } }} />
          <QuestionCard questions={four} state="cancelled" />
          <QuestionCard questions={four} state="lost" />
        </div>
      </State>
    </Section>
  )
}
