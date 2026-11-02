import type { ReactNode } from 'react'
import { cx } from '../model'
import { IconButton } from '../atoms/IconButton'

export interface ClientNotesProps {
  client: string
  /** The section's accessible name, when the client name alone repeats on the page (a past week). Defaults to `client`; the heading is unchanged. */
  label?: string
  notes: Array<{ text: string; date?: string; onEdit?: () => void }>
  /** The note shown as `editor` instead of text. */
  editingIndex?: number
  editor?: ReactNode
  emptyText?: string
  readOnly?: boolean
  className?: string
}

/** One client's notes for the week as plain bullets with their dates. Edit shows on hover, on keyboard focus and always on touch. */
export function ClientNotes({ client, label, notes, editingIndex, editor, emptyText = 'Nothing this week.', readOnly, className }: ClientNotesProps) {
  return (
    <section className={cx('cc-card', 'cc-notes', className)} aria-label={label ?? client}>
      <div className="cc-notes__head">
        <h3 className="cc-notes__name heading">{client}</h3>
        {notes.length ? (
          <span className="cc-notes__count mono-sm">
            <span aria-hidden="true">{notes.length}</span>
            <span className="cc-sr">{notes.length === 1 ? '1 note' : `${notes.length} notes`}</span>
          </span>
        ) : null}
      </div>
      {notes.length === 0 ? (
        <p className="cc-notes__empty small">{emptyText}</p>
      ) : (
        <ul className="cc-notes__list">
          {notes.map((n, i) => {
            if (editingIndex === i && editor) {
              return <li key={i} className="cc-notes__item cc-notes__item--editing">{editor}</li>
            }
            const first = n.text.split(' ').slice(0, 4).join(' ')
            return (
              <li key={i} className="cc-notes__item small">
                <span className="cc-notes__text">
                  {n.text}
                  {n.date ? <span className="cc-notes__date mono-xs">{n.date}</span> : null}
                </span>
                {readOnly ? null : <IconButton icon="pen" label={`Edit note: ${first}…`} size="sm" variant="ghost" className="cc-notes__edit" onClick={n.onEdit} />}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
