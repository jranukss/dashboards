import { useEffect, useId, useRef, useState } from 'react'
import { useToday } from '../app/today.ts'
import { useFields, useLoaded } from '../data/cache.ts'
import { Button } from '../ds/atoms/Button'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Tag } from '../ds/atoms/Tag'
import { EmptyState } from '../ds/molecules/EmptyState'
import { Menu } from '../ds/molecules/Menu'
import { ClientNotes } from '../ds/organisms/ClientNotes'
import { PageHeader } from '../ds/organisms/PageHeader'
import { AssistantChat } from '../features/notebook/AssistantChat.tsx'
import { CopyFallbackDialog } from '../features/notebook/CopyFallbackDialog.tsx'
import { toast } from '../features/toasts/useToast.ts'
import { ClientsDialog } from '../features/notebook/ClientsDialog.tsx'
import { InstructionsDialog } from '../features/notebook/InstructionsDialog.tsx'
import { focusNote, registerNotes } from '../features/notebook/focusNote.ts'
import { NoteEditor } from '../features/notebook/NoteEditor.tsx'
import type { NotebookClient } from '../../shared/model.ts'
import { weekReport } from '../../shared/report.ts'
import { dueText, noteCount, weeklyView, type ClientGroup, type PastWeek } from './weeklyView.ts'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] items-start gap-4'

/** A note being edited, and where its Edit pen is so focus can go back to it. */
interface Editing {
  id: string
  group: number
  index: number
}

/**
 * `range` names a past week's sections "<client>, <range>" so no two regions on the page share a name.
 * One note at a time turns into its editor; closing it puts focus back on the note's pen and after a move or a delete it goes to the note's new pen or its neighbour's.
 */
function NotesGrid({ groups, clients, range }: { groups: ClientGroup[]; clients: NotebookClient[]; range?: string }) {
  const [editing, setEditing] = useState<Editing>()
  const back = useRef<Pick<Editing, 'group' | 'index'>>(undefined)
  const grid = useRef<HTMLDivElement>(null)
  const held = useRef(groups)
  useEffect(() => {
    held.current = groups
  }, [groups])

  // Lets a note that moved here, or came back with Undo, take focus on its pen.
  useEffect(
    () =>
      registerNotes((id) => {
        const group = held.current.findIndex((g) => g.notes.some((n) => n.id === id))
        const index = held.current[group]?.notes.findIndex((n) => n.id === id) ?? -1
        const pen = grid.current?.querySelectorAll('section')[group]?.querySelectorAll<HTMLElement>('.cc-notes__edit')[index]
        pen?.focus()
        return !!pen
      }),
    [],
  )

  /** After a delete: the pen of the note that took its place, or the one before it, or the card's heading, or the grid. */
  function focusNeighbour(group: number, index: number) {
    requestAnimationFrame(() => {
      const section = grid.current?.querySelectorAll('section')[group]
      const pens = section?.querySelectorAll<HTMLElement>('.cc-notes__edit')
      const target = pens?.[Math.min(index, (pens?.length ?? 1) - 1)] ?? section?.querySelector<HTMLElement>('h3') ?? grid.current
      if (target && !target.matches('button')) target.setAttribute('tabindex', '-1')
      target?.focus()
    })
  }

  useEffect(() => {
    if (editing || !back.current) return
    const { group, index } = back.current
    back.current = undefined
    grid.current?.querySelectorAll('section')[group]?.querySelectorAll<HTMLElement>('.cc-notes__edit')[index]?.focus()
  }, [editing])

  return (
    <div ref={grid} className={GRID}>
      {groups.map((g, group) => {
        const at = editing?.group === group ? g.notes.findIndex((n) => n.id === editing.id) : -1
        const note = g.notes[at]
        const options = clients.filter((c) => c.removedAt === undefined || c.id === g.client.id)
        return (
          <ClientNotes
            key={g.client.id}
            client={g.client.name}
            label={range && `${g.client.name}, ${range}`}
            notes={g.notes.map((n, index) => ({ text: n.text, date: n.date, onEdit: () => setEditing({ id: n.id, group, index }) }))}
            editingIndex={at >= 0 ? at : undefined}
            editor={
              note && (
                <NoteEditor
                  note={{ id: note.id, text: note.text, clientId: g.client.id }}
                  clients={options}
                  onClose={(result) => {
                    if (result === 'kept' && editing) back.current = { group: editing.group, index: editing.index }
                    if (result === 'moved') focusNote(note.id)
                    if (result === 'deleted' && editing) focusNeighbour(editing.group, editing.index)
                    setEditing(undefined)
                  }}
                />
              )
            }
          />
        )
      })}
    </div>
  )
}

/** One past week, collapsed to its range and note count. */
function WeekRow({ week, clients, onCopy }: { week: PastWeek; clients: NotebookClient[]; onCopy: (week: PastWeek) => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <Button variant="ghost" icon={open ? 'chevronDown' : 'chevron'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="self-start">
        {week.range} · {noteCount(week.count)}
      </Button>
      {open && (
        <div id={id} className="flex flex-col gap-3">
          <Button variant="secondary" size="sm" icon="copy" aria-label={`Copy as text, ${week.range}`} className="self-start" onClick={() => onCopy(week)}>Copy as text</Button>
          <NotesGrid groups={week.groups} clients={clients} range={week.range} />
        </div>
      )}
    </div>
  )
}

/** The Previous weeks disclosure: newest week first, each its own collapsed row. */
function PreviousWeeks({ weeks, clients, onCopy }: { weeks: PastWeek[]; clients: NotebookClient[]; onCopy: (week: PastWeek) => void }) {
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
            <WeekRow key={w.due} week={w} clients={clients} onCopy={onCopy} />
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * Weekly sync notes (product/screens/weekly-sync-notes.md): this week's notes per client and the weeks before it.
 * The week follows `useToday`, so it rolls over at Wednesday 00:00 without a reload. The ⋯ menu opens the Clients and
 * Assistant instructions dialogs. Copy puts the week's plain report on the clipboard, or shows it in a dialog when the browser blocks that; the Assistant chat is the side column.
 */
export function WeeklySync() {
  const loaded = useLoaded()
  const today = useToday()
  const notebook = useFields().notebooks?.[0]
  const view = weeklyView(notebook, today)
  const clients = notebook?.clients ?? []
  const [dialog, setDialog] = useState<'clients' | 'instructions'>()
  const [fallback, setFallback] = useState<{ title: string; text: string }>()

  async function copy(cycle: string, title: string, done: string) {
    const text = weekReport(notebook, cycle)
    try {
      await navigator.clipboard.writeText(text)
      toast({ tone: 'success', text: done })
    } catch {
      toast({ tone: 'warning', text: "Couldn't copy. Your browser blocked the clipboard." })
      setFallback({ title, text })
    }
  }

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
            <Button icon="copy" disabled={view.count === 0} title={view.count === 0 ? 'Nothing to copy yet' : undefined} onClick={() => void copy(view.due, "Copy this week's notes", "Copied this week's notes")}>Copy this week</Button>
            <Menu label="Notebook settings and clients" icon="dots" variant="ghost" align="end" items={[{ label: 'Assistant instructions', onSelect: () => setDialog('instructions') }, { label: 'Clients', onSelect: () => setDialog('clients') }]} />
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
              {!view.hasClients && <EmptyState headingLevel={3} title="No clients yet" action="Add client" onAction={() => setDialog('clients')}>Add the clients you report on, or just tell the Assistant about one.</EmptyState>}
              <NotesGrid groups={view.current} clients={clients} />
              {view.past.length > 0 && <PreviousWeeks weeks={view.past} clients={clients} onCopy={(w) => void copy(w.due, `Copy ${w.range}`, `Copied ${w.range}`)} />}
            </>
          )}
        </div>
        <div className="min-w-0 flex-[1_1_320px] sm:sticky sm:top-4 xl:max-w-[26rem]">
          <AssistantChat notebook={notebook} due={view.due} />
        </div>
      </div>
      {fallback && <CopyFallbackDialog title={fallback.title} text={fallback.text} onClose={() => setFallback(undefined)} />}
      {dialog === 'clients' && <ClientsDialog notebook={notebook} onClose={() => setDialog(undefined)} />}
      {dialog === 'instructions' && <InstructionsDialog notebook={notebook} onClose={() => setDialog(undefined)} />}
    </>
  )
}
