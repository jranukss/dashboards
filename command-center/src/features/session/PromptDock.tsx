import { Fragment, useState } from 'react'
import type { ChatPrompt } from '../../../shared/chat.ts'
import { ruleWords } from '../../../shared/promptRule.ts'
import { answerPrompt, type PromptReply } from '../../data/sessions.ts'
import { Icon } from '../../ds/atoms/Icon'
import { Prose } from '../../ds/atoms/Prose'
import { PermissionCard } from '../../ds/organisms/PermissionCard'
import { QuestionCard, type QuestionAnswer } from '../../ds/organisms/QuestionCard'
import { Markdowned } from './ChatItems.tsx'
import { HELPER_UNREACHABLE } from './chatText.ts'
import { cardBody, cardHeading, cardKind, questionsOf } from './promptText.ts'

/** The answer a question card sends: each question's text mapped to the one choice, or all of them for a multiple-choice one; "Other" counts only with text. */
function questionReply(prompt: ChatPrompt, answers: Record<string, QuestionAnswer>): PromptReply {
  const sent: Record<string, string | string[]> = {}
  for (const q of questionsOf(prompt)) {
    const answer = answers[q.id]
    const other = answer?.other?.trim()
    const values = [...(answer?.values ?? []), ...(other ? [other] : [])]
    sent[q.question] = q.multi ? values : (values[0] ?? '')
  }
  return { answers: sent }
}

/** One waiting request as a card. Its note and answers are its own: they stay while other cards come and go. */
function PromptCard({ sessionId, prompt }: { sessionId: string; prompt: ChatPrompt }) {
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string>()
  const [note, setNote] = useState('')
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({})

  const send = async (reply: PromptReply) => {
    setBusy(true)
    setRefused(undefined)
    const result = await answerPrompt(sessionId, prompt.promptId, reply)
    setBusy(false)
    // 404: another window answered first (or Claude took the request back). The stream shows the answer that won, so this one says nothing.
    if (!result.ok && result.status !== 404) setRefused(result.error)
  }

  const heading = cardHeading(prompt)
  let card
  if (prompt.kind === 'question') {
    card = (
      <QuestionCard
        id={prompt.promptId}
        docked
        title={heading}
        questions={questionsOf(prompt)}
        answers={answers}
        onChange={(id, answer) => setAnswers((before) => ({ ...before, [id]: answer }))}
        onSubmit={() => void send(questionReply(prompt, answers))}
        busy={busy}
      />
    )
  } else {
    const plan = prompt.kind === 'plan'
    const body = cardBody(prompt)
    const offered = prompt.allowAlways ? ruleWords(prompt.suggestions) : undefined
    card = (
      <PermissionCard
        id={prompt.promptId}
        docked
        kind={cardKind(prompt)}
        title={heading}
        tool={plan ? undefined : prompt.toolName}
        summary={body.summary}
        code={body.code}
        path={body.path}
        diff={body.diff}
        rule={offered?.rule}
        ruleScope={offered?.scope}
        note={note}
        onNoteChange={(e) => setNote(e.target.value)}
        onAllow={() => void send(plan ? { plan: 'acceptEdits' } : { allow: 'once' })}
        onAllowAsk={() => void send({ plan: 'default' })}
        onAlways={() => void send({ allow: 'always' })}
        onDeny={() => void send({ deny: note.trim() })}
        busy={busy}
      >
        {plan ? (
          <Prose>
            <Markdowned text={prompt.summary} />
          </Prose>
        ) : null}
        {body.text ? <p className="cc-prompt__path mono-sm">{body.text}</p> : null}
      </PermissionCard>
    )
  }
  return (
    <Fragment>
      {card}
      {refused ? (
        <p role="alert" className="cc-prompt__why caption">
          <Icon name="alert" size={12} />
          {refused}
        </p>
      ) : null}
    </Fragment>
  )
}

export interface PromptDockProps {
  sessionId: string
  /** The pending requests, oldest first. */
  prompts: readonly ChatPrompt[]
  /** The helper cannot be reached: nothing can be sent, and the cards say why (C-CHAT-15). */
  unreachable?: boolean
}

/**
 * The requests waiting for Juan, docked above the message box, oldest first (handoff session-page.md, "Dock"). A card never takes focus
 * on its own. While the helper is out of reach every control in the dock is disabled by its fieldset, with the reason in words.
 */
export function PromptDock({ sessionId, prompts, unreachable = false }: PromptDockProps) {
  if (!prompts.length) return null
  return (
    <fieldset className="cc-session__dock" disabled={unreachable} aria-labelledby={`${sessionId}-requests`}>
      {/* The cards' headings are h3: this one keeps the page's heading levels in order (title h1, requests h2, cards h3). */}
      <h2 id={`${sessionId}-requests`} className="cc-sr">
        Requests from Claude
      </h2>
      {unreachable ? <p className="cc-prompt__why caption">{HELPER_UNREACHABLE}</p> : null}
      {prompts.map((prompt) => (
        <PromptCard key={prompt.promptId} sessionId={sessionId} prompt={prompt} />
      ))}
    </fieldset>
  )
}
