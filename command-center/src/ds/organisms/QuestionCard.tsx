import { useId } from 'react'
import { Fragment } from 'react'
import { cx } from '../model'
import { hasVisibleText } from '../../../shared/visibleText.ts'
import { Button } from '../atoms/Button'
import { Choice } from '../atoms/Choice'
import { Icon } from '../atoms/Icon'
import { Tag } from '../atoms/Tag'
import { TextInput } from '../atoms/TextInput'

export interface QuestionAnswer {
  values: string[]
  /** null = Other not chosen; a string (even empty) = Other chosen. */
  other: string | null
}

export interface QuestionItem {
  id: string
  header?: string
  question: string
  multi?: boolean
  options: Array<{ label: string; description?: string }>
}

export interface QuestionCardProps {
  questions: QuestionItem[]
  answers?: Record<string, QuestionAnswer>
  onChange?: (questionId: string, answer: QuestionAnswer) => void
  onSubmit?: () => void
  state?: 'pending' | 'answered' | 'cancelled' | 'lost'
  busy?: boolean
  title?: string
  docked?: boolean
  time?: string
  id?: string
  className?: string
}

/** Other with no text does not count as an answer. */
function answerCount(a?: QuestionAnswer) {
  return (a?.values.length ?? 0) + (a?.other != null && hasVisibleText(a.other) ? 1 : 0)
}

/** Claude asks 1 to 4 questions with 2 to 4 options each, plus "Other". Send stays off, with the reason shown, until every question has an answer (TR-024 pattern). */
export function QuestionCard(p: QuestionCardProps) {
  const state = p.state ?? 'pending'
  const generated = useId()
  const id = p.id ?? generated
  const answers = p.answers ?? {}
  const heading = p.title || (p.questions.length === 1 ? 'Claude has a question' : `Claude has ${p.questions.length} questions`)

  if (state !== 'pending') {
    if (state === 'lost' || state === 'cancelled') {
      const msg = state === 'lost' ? 'Cancelled when the background helper stopped. Claude asks again when it continues.' : 'Claude no longer needs this.'
      return (
        <div className={cx('cc-prompt', 'cc-prompt--receipt', `cc-prompt--${state}`, p.className)} role="group" aria-label={`${heading}: ${msg}`}>
          <span className="cc-prompt__ricon" aria-hidden="true"><Icon name={state === 'lost' ? 'alert' : 'stop'} size={14} /></span>
          <div className="cc-prompt__rbody">
            <span className="cc-prompt__rline small"><b>{heading}</b></span>
            <span className="cc-prompt__rmsg caption">{msg}</span>
          </div>
        </div>
      )
    }
    return (
      <div className={cx('cc-prompt', 'cc-prompt--receipt', 'cc-prompt--answered', p.className)} role="group" aria-label={`Answered: ${heading}`}>
        <span className="cc-prompt__ricon" aria-hidden="true"><Icon name="check" size={14} /></span>
        <div className="cc-prompt__rbody">
          <span className="cc-prompt__rline small"><b>Answered</b></span>
          <dl className="cc-prompt__answers small">
            {p.questions.map((q) => {
              const a = answers[q.id]
              const vals = (a?.values ?? []).concat(a?.other ? [a.other] : [])
              return (
                <Fragment key={q.id}>
                  <dt>{q.header || q.question}</dt>
                  <dd>{vals.join(', ')}</dd>
                </Fragment>
              )
            })}
          </dl>
        </div>
        {p.time ? <span className="cc-msg__time mono-xs">{p.time}</span> : null}
      </div>
    )
  }

  const unanswered = p.questions.some((q) => answerCount(answers[q.id]) === 0)
  const set = (q: QuestionItem, next: QuestionAnswer) => p.onChange?.(q.id, next)
  return (
    <section className={cx('cc-card', 'cc-prompt', 'cc-prompt--question', p.docked && 'cc-prompt--docked', p.className)} aria-labelledby={`${id}-t`}>
      <div className="cc-prompt__head">
        <span className="cc-prompt__icon" aria-hidden="true"><Icon name="question" size={16} /></span>
        <h3 id={`${id}-t`} className="cc-prompt__title heading" tabIndex={-1}>{heading}</h3>
      </div>
      <div className="cc-prompt__scroll">
        <div className="cc-prompt__qs">
          {p.questions.map((q) => {
            const a = answers[q.id] ?? { values: [], other: null }
            const otherOn = a.other !== null
            const name = `${id}-${q.id}`
            const multi = !!q.multi
            const type = multi ? 'checkbox' : 'radio'
            return (
              <fieldset key={q.id} className="cc-q">
                <legend className="cc-q__legend body-strong">
                  {q.header ? <Tag tone="outline">{q.header}</Tag> : null}
                  <span className="cc-q__text">{q.question}</span>
                </legend>
                {multi ? <span className="cc-q__hint caption">Choose all that apply</span> : null}
                <div className="cc-q__opts">
                  {q.options.map((o) => {
                    const on = a.values.includes(o.label)
                    return (
                      <Choice
                        key={o.label}
                        type={type}
                        name={name}
                        value={o.label}
                        label={o.label}
                        description={o.description}
                        checked={on}
                        disabled={p.busy}
                        onChange={() => set(q, multi ? { values: on ? a.values.filter((v) => v !== o.label) : [...a.values, o.label], other: a.other } : { values: [o.label], other: null })}
                      />
                    )
                  })}
                  <Choice
                    type={type}
                    name={name}
                    value="__other"
                    label="Other"
                    checked={otherOn}
                    disabled={p.busy}
                    onChange={() => set(q, multi ? { values: a.values, other: otherOn ? null : '' } : { values: [], other: '' })}
                  >
                    {otherOn ? (
                      <TextInput
                        className="cc-q__other"
                        aria-label={`Your answer to: ${q.question}`}
                        value={a.other ?? ''}
                        placeholder="Type your answer"
                        onChange={(e) => set(q, { values: a.values, other: e.target.value })}
                      />
                    ) : null}
                  </Choice>
                </div>
              </fieldset>
            )
          })}
        </div>
      </div>
      <div className="cc-prompt__foot">
        <div className="cc-prompt__actions">
          <Button variant="primary" icon="send" disabled={unanswered} loading={p.busy} onClick={p.onSubmit} aria-describedby={unanswered ? `${id}-why` : undefined}>
            Send answers
          </Button>
          {unanswered ? (
            <span id={`${id}-why`} className="cc-prompt__why caption">
              <Icon name="alert" size={12} />
              Answer every question to send.
            </span>
          ) : null}
        </div>
      </div>
    </section>
  )
}
