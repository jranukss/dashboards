import type { AnsweredQuestion, CancelReason, ChatItem } from '../../../shared/chat.ts'
import { Icon } from '../../ds/atoms/Icon'
import { PermissionCard } from '../../ds/organisms/PermissionCard'
import { QuestionCard, type QuestionAnswer, type QuestionItem } from '../../ds/organisms/QuestionCard'

const AGAIN = 'Claude asks again when it continues.'

/** Why Command Center cancelled a request (C-PERM-12 to C-PERM-15). A switch names the view Juan switched to. */
const CANCELLED: Record<CancelReason | 'helper-stop' | 'helper-restart', string> = {
  'helper-stop': `Cancelled when the background helper stopped. ${AGAIN}`,
  'helper-restart': `Cancelled because the background helper restarted. ${AGAIN}`,
  archive: `Cancelled when the project was archived. ${AGAIN}`,
  switch: `Cancelled when you switched to the terminal. ${AGAIN}`,
}

/** A request Command Center cancelled, as the one-line receipt the cards use: the request line, then the reason. */
export function CancelledReceipt({ line, reason, switchedTo, time }: { line: string; reason: keyof typeof CANCELLED; switchedTo?: 'chat' | 'terminal'; time?: string }) {
  const text = reason === 'switch' && switchedTo === 'chat' ? `Cancelled when you switched to the chat. ${AGAIN}` : CANCELLED[reason]
  const helper = reason.startsWith('helper')
  return (
    <div className={`cc-prompt cc-prompt--receipt cc-prompt--${helper ? 'lost' : 'cancelled'}`} role="group" aria-label={`${line} ${text}`}>
      <span className="cc-prompt__ricon" aria-hidden="true">
        <Icon name={helper ? 'alert' : 'stop'} size={14} />
      </span>
      <div className="cc-prompt__rbody">
        <span className="cc-prompt__rline small">
          <b>{line}</b>
        </span>
        <span className="cc-prompt__rmsg caption">{text}</span>
      </div>
      {time ? <span className="cc-msg__time mono-xs">{time}</span> : null}
    </div>
  )
}

/** The answered question card: each question with what Juan chose. */
function answeredQuestions(answers: readonly AnsweredQuestion[] = []): { questions: QuestionItem[]; answers: Record<string, QuestionAnswer> } {
  return {
    questions: answers.map((a, i) => ({ id: String(i), question: a.question, ...(a.header ? { header: a.header } : {}), options: [] })),
    answers: Object.fromEntries(answers.map((a, i) => [String(i), { values: a.values, other: null }])),
  }
}

type Receipt = Extract<ChatItem, { kind: 'answered' | 'withdrawn' | 'cancelled' }>

/** What a request left in the log: the card turned into one line (C-PERM-8, C-PERM-9, C-PERM-14, C-PERM-15, C-Q-3, C-PLAN-4). */
export function RequestReceipt({ item, time }: { item: Receipt; time?: string }) {
  const plan = item.promptKind === 'plan'
  if (item.kind === 'cancelled') return <CancelledReceipt line={item.line} reason={item.reason} switchedTo={item.switchedTo} time={time} />
  if (item.promptKind === 'question') {
    if (item.kind === 'withdrawn') return <QuestionCard state="cancelled" title={item.line} questions={[]} />
    return <QuestionCard state="answered" time={time} {...answeredQuestions(item.answers)} />
  }
  const kind = plan ? 'plan' : 'other'
  if (item.kind === 'withdrawn') return <PermissionCard state="cancelled" kind={kind} title={item.line} time={time} />
  const state = item.result === 'always' ? 'always' : item.result === 'denied' ? 'denied' : 'allowed'
  return <PermissionCard state={state} kind={kind} title={item.line} rule={item.rule} note={item.note} time={time} />
}
