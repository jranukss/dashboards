import { useState } from 'react'
import { useNavigate } from 'react-router'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { useNow } from '../../app/now.ts'
import { useLoaded, useSessions } from '../../data/cache.ts'
import { Button } from '../../ds/atoms/Button'
import { Skeleton } from '../../ds/atoms/Skeleton'
import { EmptyState } from '../../ds/molecules/EmptyState'
import { SessionRow } from '../../ds/molecules/SessionRow'
import { PageHeader } from '../../ds/organisms/PageHeader'
import { lastActiveText, orderSessions, rowLine, rowState, SHOWN } from '../projectSessions/sessionList.ts'

/** Where the empty page of a new free-standing conversation is. */
export const NEW_CONVERSATION = '/conversations/new'

/**
 * The General conversations page (handoff/v2/screens/session-lists.md): New conversation and the free-standing conversations in the order of a
 * project's sessions tab, rows without a project. Conversations of general tasks are not here; they are on their cards (C-SES-17).
 */
export function GeneralConversations() {
  const navigate = useNavigate()
  const now = useNow()
  const loaded = useLoaded()
  const all = useSessions()
  const [showOlder, setShowOlder] = useState(false)
  const mine = orderSessions(sessionsByOwner(all, { kind: 'general' }))
  const listed = showOlder ? mine : mine.slice(0, SHOWN)
  const older = mine.length - SHOWN
  const start = () => navigate(NEW_CONVERSATION)

  return (
    <>
      <PageHeader
        title="General conversations"
        meta="Claude can read files and search the web here. It can't change anything."
        actions={
          // The empty state has its own New conversation: one primary button on the page.
          !loaded || mine.length > 0 ? (
            <Button variant="primary" icon="plus" onClick={start}>
              New conversation
            </Button>
          ) : undefined
        }
      />
      <section className="cc-card cc-panel" aria-labelledby="general-conversations" aria-busy={!loaded}>
        <div className="cc-panel__head">
          <h2 id="general-conversations" className="cc-panel__title heading">
            Conversations
          </h2>
        </div>
        {!loaded ? (
          <ul className="cc-srow-list" aria-label="Loading conversations">
            {[0, 1, 2].map((i) => (
              <li key={i} className="cc-srow">
                <Skeleton lines={2} />
              </li>
            ))}
          </ul>
        ) : mine.length === 0 ? (
          <EmptyState compact title="No general conversations yet." icon="chat" headingLevel={3} action="New conversation" onAction={start}>
            Start one to ask Claude something without making a task.
          </EmptyState>
        ) : (
          <>
            <ul className="cc-srow-list">
              {listed.map((session) => (
                <li key={session.id}>
                  <SessionRow
                    title={session.title}
                    state={rowState(session)}
                    view={session.view}
                    line={rowLine(session)}
                    time={lastActiveText(session, now)}
                    href={`/sessions/${encodeURIComponent(session.id)}`}
                  />
                </li>
              ))}
            </ul>
            {older > 0 && (
              <Button variant="ghost" icon={showOlder ? 'chevronDown' : 'chevron'} aria-expanded={showOlder} onClick={() => setShowOlder((v) => !v)}>
                {showOlder ? 'Hide older' : 'Show older'} ({older})
              </Button>
            )}
            <p className="caption text-muted">Conversations of general tasks are on their cards.</p>
          </>
        )}
      </section>
    </>
  )
}
