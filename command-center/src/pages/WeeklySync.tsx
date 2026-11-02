import { useId, useState } from 'react'
import { useToday } from '../app/today.ts'
import { useFields, useLoaded } from '../data/cache.ts'
import { Button } from '../ds/atoms/Button'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Tag } from '../ds/atoms/Tag'
import { EmptyState } from '../ds/molecules/EmptyState'
import { Menu } from '../ds/molecules/Menu'
import { ClientNotes } from '../ds/organisms/ClientNotes'
import { PageHeader } from '../ds/organisms/PageHeader'
import { dueText, noteCount, weeklyView, type ClientGroup, type PastWeek } from './weeklyView.ts'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] items-start gap-4'

/** `range` names a past week's sections "<client>, <range>" so no two regions on the page share a name. */
function NotesGrid({ groups, range }: { groups: ClientGroup[]; range?: string }) {
  return (
    <div className={GRID}>
      {groups.map((g) => (
        // Editing comes with T10.04, so the notes are read-only until then.
        <ClientNotes key={g.client.id} client={g.client.name} label={range && `${g.client.name}, ${range}`} notes={g.notes.map((n) => ({ text: n.text, date: n.date }))} readOnly />
      ))}
    </div>
  )
}

/** One past week, collapsed to its range and note count. */
function WeekRow({ week }: { week: PastWeek }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <Button variant="ghost" icon={open ? 'chevronDown' : 'chevron'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="self-start">
        {week.range} Â· {noteCount(week.count)}
      </Button>
      {open && (
        <div id={id}>
          <NotesGrid groups={week.groups} range={week.range} />
        </div>
      )}
    </div>
  )
}

/** The Previous weeks disclosure: newest week first, each its own collapsed row. */
function PreviousWeeks({ weeks }: { weeks: PastWeek[] }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <section className="flex flex-col gap-3">
      <h2 className="self-start">
        <Button variant="ghost" icon={open ? 'chevronDown' : 'chevron'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          Previous weeks <span className="mono-sm text-muted">{weeks.length}</span>
        </Button>
      </h2>
      {open && (
        <div id={id} className="flex flex-col gap-3">
          {weeks.map((w) => (
            <WeekRow key={w.due} week={w} />
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * Weekly sync notes (product/screens/weekly-sync-notes.md): this week's notes per client and the weeks before it.
 * The week follows `useToday`, so it rolls over at Wednesday 00:00 without a reload. Copy, the â‹¯ menu and Add client
 * do nothing yet (T10.05, T10.04); the Assistant goes in the side column (T10.03).
 */
export function WeeklySync() {
  const loaded = useLoaded()
  const today = useToday()
  const notebook = useFields().notebooks?.[0]
  const view = weeklyView(notebook, today)

  return (
    <>
      <PageHeader
        eyebrow="Notebook"
        title="Weekly sync notes"
        meta={
          <>
            <span className="font-semibold text-ink">This week: {view.range}</span>
            <Tag tone="accent" icon="clock">{dueText(today, view.due)}</Tag>
            <span className="mono-sm">{noteCount(view.count)}</span>
          </>
        }
        actions={
          <>
            <Button icon="copy" disabled={view.count === 0} title={view.count === 0 ? 'Nothing to copy yet' : undefined}>Copy this week</Button>
            <Menu label="Notebook settings and clients" icon="dots" variant="ghost" align="end" items={[{ label: 'Assistant instructions' }, { label: 'Clients' }]} />
          </>
        }
      />
      <div className="flex flex-wrap items-start gap-6" aria-busy={!loaded}>
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          {!loaded ? (
            <Skeleton height={96} />
          ) : (
            <>
              <h2 className="cc-sr">This week</h2>
              {!view.hasClients && <EmptyState headingLevel={3} title="No clients yet" action="Add client">Add the clients you report on, or just tell the Assistant about one.</EmptyState>}
              <NotesGrid groups={view.current} />
              {view.past.length > 0 && <PreviousWeeks weeks={view.past} />}
            </>
          )}
        </div>
      </div>
    </>
  )
}
