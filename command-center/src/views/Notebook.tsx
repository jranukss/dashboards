import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStore } from '../state/store'
import type { Notebook, NotebookClient, NotebookEntry } from '../state/types'
import { DEFAULT_SYNC_INSTRUCTIONS } from '../state/seed'
import { Button, Card, Icon, IconButton, Modal, Pulse, inputClass, textareaClass } from '../components/ui'
import { cycleEnd, cycleLabel, cycleShortLabel, daysLeft } from '../lib/cycle'
import { clock, cx, uid } from '../lib/util'

const day = (at: number) => new Date(at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

function dueText(end: string, now: number) {
  const d = daysLeft(end, now)
  const weekday = new Date(end + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })
  return d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due ${weekday} · in ${d} days`
}

/** Plain-text report for a cycle, ready to paste: each client with notes, then one bullet per note. */
function reportText(nb: Notebook, cycle: string) {
  const blocks: string[] = []
  for (const c of nb.clients) {
    const es = nb.entries.filter((e) => e.cycle === cycle && e.clientId === c.id).sort((a, b) => a.at - b.at)
    if (es.length) blocks.push([c.name, ...es.map((e) => `- ${e.text}`)].join('\n'))
  }
  return blocks.join('\n\n')
}

export function NotebookView({ notebookId }: { notebookId: string }) {
  const s = useStore()
  const nb = s.notebooks.find((n) => n.id === notebookId)
  const [dialog, setDialog] = useState<'instructions' | 'clients' | null>(null)
  if (!nb) return <p className="p-8">This notebook no longer exists.</p>
  const current = cycleEnd(s.now, nb.dueWeekday)
  const past = [...new Set(nb.entries.map((e) => e.cycle))].filter((c) => c < current).sort().reverse()
  const thisWeek = nb.entries.filter((e) => e.cycle === current)
  const due = daysLeft(current, s.now)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(nb, current))
      s.toast("Copied this week's notes")
    } catch {
      s.toast('Could not copy. Your browser blocked the clipboard.', 'warn')
    }
  }

  return (
    <div className="flex flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
          <h1 className="m-0 text-[26px] font-bold tracking-tight">{nb.name}</h1>
          <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-2">
            <span className="font-semibold text-ink">This week: {cycleLabel(current)}</span>
            <span className={cx('rounded-md px-1.5 py-px text-xs font-semibold', due <= 1 ? 'bg-[#FDE4E1] text-danger' : 'bg-app text-ink-2')}>{dueText(current, s.now)}</span>
            <span className="text-muted">
              {thisWeek.length} {thisWeek.length === 1 ? 'note' : 'notes'}
            </span>
          </p>
        </div>
        <Button onClick={copy}>
          <Icon name="copy" />
          Copy this week
        </Button>
        <NotebookMenu
          items={[
            { label: 'Assistant instructions', hint: 'How it files your notes', run: () => setDialog('instructions') },
            { label: 'Clients', hint: `${nb.clients.filter((c) => !c.archived).length} in this notebook`, run: () => setDialog('clients') },
          ]}
        />
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          <CycleNotes nb={nb} cycle={current} />
          {past.length > 0 && <PreviousWeeks nb={nb} cycles={past} />}
        </div>
        <Assistant nb={nb} />
      </div>

      {dialog === 'instructions' && <InstructionsDialog nb={nb} onClose={() => setDialog(null)} />}
      {dialog === 'clients' && <ClientsDialog nb={nb} onClose={() => setDialog(null)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ notes */

function CycleNotes({ nb, cycle, compact }: { nb: Notebook; cycle: string; compact?: boolean }) {
  const clients = nb.clients.filter((c) => !c.archived || nb.entries.some((e) => e.cycle === cycle && e.clientId === c.id))
  return (
    <div className={cx('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fill,minmax(300px,1fr))]')}>
      {clients.map((c) => (
        <ClientNotes key={c.id} nb={nb} client={c} entries={nb.entries.filter((e) => e.cycle === cycle && e.clientId === c.id).sort((a, b) => a.at - b.at)} compact={compact} />
      ))}
    </div>
  )
}

function ClientNotes({ nb, client, entries, compact }: { nb: Notebook; client: NotebookClient; entries: NotebookEntry[]; compact?: boolean }) {
  return (
    <section aria-label={client.name} className={cx('flex flex-col gap-1', compact ? 'border-t border-line pt-3 first:border-t-0 first:pt-0' : 'rounded-[14px] border border-line bg-surface p-4')}>
      <h2 className="m-0 mb-1 flex items-center gap-2 text-[15px] font-bold">
        {client.name}
        {client.archived && <span className="text-xs font-normal text-muted">(removed)</span>}
        <span className="font-mono text-xs font-normal text-muted">{entries.length || ''}</span>
      </h2>
      {entries.length === 0 && <p className="m-0 text-[13px] text-muted">Nothing this week.</p>}
      <ul className="m-0 flex list-none flex-col p-0">
        {entries.map((e) => (
          <EntryRow key={e.id} nb={nb} entry={e} />
        ))}
      </ul>
    </section>
  )
}

function EntryRow({ nb, entry }: { nb: Notebook; entry: NotebookEntry }) {
  const s = useStore()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(entry.text)
  const [clientId, setClientId] = useState(entry.clientId)
  const save = () => {
    if (!text.trim()) return
    s.updateEntry(nb.id, entry.id, { text: text.trim(), clientId })
    setEditing(false)
    if (clientId !== entry.clientId) s.toast(`Moved to ${nb.clients.find((c) => c.id === clientId)?.name}`)
  }
  if (editing)
    return (
      <li className="flex flex-col gap-2 rounded-lg bg-app p-2.5">
        <label htmlFor={`en-${entry.id}`} className="sr-only">Note</label>
        <textarea
          id={`en-${entry.id}`}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              save()
            }
          }}
          className={textareaClass}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`ec-${entry.id}`} className="sr-only">Client</label>
          <select id={`ec-${entry.id}`} value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputClass.replace('w-full', 'w-auto') + ' min-h-9 text-[13px]'}>
            {nb.clients.filter((c) => !c.archived || c.id === entry.clientId).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <Button variant="primary" size="sm" className="min-h-9" onClick={save}>Save</Button>
          <Button size="sm" className="min-h-9" onClick={() => { setEditing(false); setText(entry.text); setClientId(entry.clientId) }}>Cancel</Button>
          <Button
            variant="danger"
            size="sm"
            className="ml-auto min-h-9"
            onClick={() => {
              s.deleteEntries(nb.id, [entry.id])
              s.toast('Note deleted', 'ok', { label: 'Undo', run: () => s.restoreEntries(nb.id, [entry]) })
            }}
          >
            <Icon name="trash" size={14} />
            Delete
          </Button>
        </div>
        {entry.raw && <p className="m-0 text-xs text-muted">You said: “{entry.raw}”</p>}
      </li>
    )
  return (
    <li className="group -mx-1.5 flex items-start gap-2 rounded-lg px-1.5 py-1.5 hover:bg-app">
      <span aria-hidden="true" className="mt-[9px] size-1.5 flex-none rounded-full bg-[#B9BECA]" />
      <span className="min-w-0 flex-1 text-sm leading-relaxed">
        {entry.text}
        <span className="ml-2 text-xs whitespace-nowrap text-muted">{day(entry.at)}</span>
      </span>
      <IconButton label={`Edit “${entry.text}”`} icon="pen" className="-my-1 size-8 min-h-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => setEditing(true)} />
    </li>
  )
}

function PreviousWeeks({ nb, cycles }: { nb: Notebook; cycles: string[] }) {
  const [open, setOpen] = useState(false)
  const [week, setWeek] = useState<string | null>(null)
  return (
    <section aria-label="Previous weeks" className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-9 items-center gap-2 self-start rounded-lg px-1 text-sm font-semibold text-ink-2 hover:text-ink cursor-pointer">
        <span aria-hidden="true" className={cx('inline-block transition-transform', open && 'rotate-90')}>›</span>
        Previous weeks
        <span className="font-mono text-xs font-normal text-muted">{cycles.length}</span>
      </button>
      {open && (
        <ul className="cc-in m-0 flex list-none flex-col overflow-hidden rounded-xl border border-line bg-surface p-0">
          {cycles.map((c) => {
            const n = nb.entries.filter((e) => e.cycle === c).length
            const expanded = week === c
            return (
              <li key={c} className="border-t border-line first:border-t-0">
                <button type="button" aria-expanded={expanded} onClick={() => setWeek(expanded ? null : c)} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm hover:bg-app cursor-pointer">
                  <span aria-hidden="true" className={cx('inline-block text-muted transition-transform', expanded && 'rotate-90')}>›</span>
                  <span className="flex-1 font-semibold">{cycleShortLabel(c)}</span>
                  <span className="text-xs text-muted">{n} {n === 1 ? 'note' : 'notes'}</span>
                </button>
                {expanded && (
                  <div className="flex flex-col gap-3 px-4 pb-4">
                    <CycleNotes nb={nb} cycle={c} compact />
                    <CopyWeek nb={nb} cycle={c} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function CopyWeek({ nb, cycle }: { nb: Notebook; cycle: string }) {
  const s = useStore()
  return (
    <Button
      size="sm"
      className="min-h-9 self-start"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(reportText(nb, cycle))
          s.toast(`Copied ${cycleShortLabel(cycle)}`)
        } catch {
          s.toast('Could not copy. Your browser blocked the clipboard.', 'warn')
        }
      }}
    >
      <Icon name="copy" size={14} />
      Copy as text
    </Button>
  )
}

/* -------------------------------------------------------------- assistant */

function Assistant({ nb }: { nb: Notebook }) {
  const s = useStore()
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const current = cycleEnd(s.now, nb.dueWeekday)
  const chat = nb.chat?.cycle === current ? nb.chat : undefined
  const count = chat?.messages.length ?? 0
  const seen = useRef(count)
  useEffect(() => {
    if (count === seen.current && !chat?.replying) return
    seen.current = count
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [count, chat?.replying])

  const send = () => {
    if (!draft.trim() || chat?.replying) return
    s.notebookSend(nb.id, draft)
    setDraft('')
  }
  const lastAsks = chat && !chat.replying && (chat.pending?.length ?? 0) > 0

  return (
    <Card className="flex max-h-[calc(100vh-120px)] min-w-0 flex-[1_1_340px] flex-col self-stretch lg:sticky lg:top-6 lg:max-w-[420px]">
      <div className="flex flex-col gap-0.5 border-b border-line px-4 py-3">
        <h2 className="m-0 flex items-center gap-2 text-[15px] font-bold">
          <Icon name="spark" size={15} className="text-accent" />
          Assistant
        </h2>
        <p className="m-0 text-xs leading-snug text-muted">Tell it what happened, in your own words. It files each note under the right client, fixes the wording, and asks when something is missing.</p>
      </div>
      <ol aria-label="Conversation" className="m-0 flex min-h-[160px] flex-1 list-none flex-col gap-3 overflow-y-auto p-4">
        {!chat && <li className="text-[13px] text-muted">Nothing yet this week. Try: “acme wants SSO with Okta, globex renewed for two years”.</li>}
        {chat?.messages.map((m, i) => (
          <li key={i} className={cx('flex flex-col gap-1', m.role === 'you' ? 'items-end' : 'items-start')}>
            <span className="px-1 text-[11px] text-muted">{m.role === 'you' ? 'You' : 'Assistant'} · {clock(m.at)}</span>
            <div className={cx('max-w-[92%] rounded-xl px-3 py-2 text-[13.5px] leading-relaxed', m.role === 'you' ? 'rounded-br-sm bg-accent-tint' : 'rounded-bl-sm border border-line bg-surface')}>{m.text}</div>
            {m.filed && <Filed nb={nb} ids={m.filed} />}
          </li>
        ))}
        {chat?.replying && (
          <li role="status" className="flex items-center gap-2 text-[13px] text-accent-ink">
            <Pulse />
            Filing…
          </li>
        )}
      </ol>
      <div ref={endRef} className="flex flex-col gap-2 border-t border-line p-3">
        <label htmlFor="nb-input" className="sr-only">Tell the assistant</label>
        <textarea
          id="nb-input"
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={lastAsks ? 'Answer the question above' : 'What happened? e.g. initech pushed the kickoff to nov'}
          className={cx(textareaClass, lastAsks && 'border-wait-line')}
        />
        <div className="flex items-center gap-2">
          <Button variant="primary" onClick={send} disabled={!draft.trim() || !!chat?.replying}>
            <Icon name="send" size={13} />
            Send
          </Button>
          <span className="text-xs text-muted">Enter sends</span>
        </div>
      </div>
    </Card>
  )
}

/** Notes a reply filed, shown under it with Undo. */
function Filed({ nb, ids }: { nb: Notebook; ids: string[] }) {
  const s = useStore()
  const entries = ids.map((id) => nb.entries.find((e) => e.id === id)).filter((e): e is NotebookEntry => !!e)
  if (!entries.length) return <span className="px-1 text-xs text-muted">Undone</span>
  return (
    <div className="flex w-full max-w-[92%] flex-col gap-1">
      {entries.map((e) => (
        <div key={e.id} className="flex items-start gap-2 rounded-lg bg-done-soft px-2.5 py-1.5 text-[12.5px] leading-snug text-done-ink">
          <Icon name="check" size={13} className="mt-0.5" />
          <span className="min-w-0 flex-1">
            <b>{nb.clients.find((c) => c.id === e.clientId)?.name}:</b> {e.text}
          </span>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          s.deleteEntries(nb.id, entries.map((e) => e.id))
          s.toast(entries.length === 1 ? 'Removed the note' : `Removed ${entries.length} notes`, 'ok', { label: 'Undo', run: () => s.restoreEntries(nb.id, entries) })
        }}
        className="min-h-8 self-start px-1 text-xs font-semibold text-accent hover:underline cursor-pointer"
      >
        Undo
      </button>
    </div>
  )
}

/* ------------------------------------------------------------ ⋯ menu */

function NotebookMenu({ items }: { items: { label: string; hint: string; run: () => void }[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Notebook settings"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-[10px] border border-line-2 bg-surface text-ink-2 hover:bg-app cursor-pointer"
      >
        <Icon name="dots" size={20} strokeWidth={3.2} />
      </button>
      {open && (
        <div role="menu" className="cc-in absolute right-0 z-20 mt-1.5 flex w-64 flex-col rounded-xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_rgba(21,23,28,0.18)]">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                it.run()
              }}
              className="flex min-h-11 flex-col items-start justify-center rounded-lg px-3 py-1.5 text-left hover:bg-app cursor-pointer"
            >
              <span className="text-sm font-semibold">{it.label}</span>
              <span className="text-xs text-muted">{it.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function InstructionsDialog({ nb, onClose }: { nb: Notebook; onClose: () => void }) {
  const s = useStore()
  const [text, setText] = useState(nb.instructions)
  const dirty = text !== nb.instructions
  return (
    <Modal
      title="Assistant instructions"
      width={720}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => setText(DEFAULT_SYNC_INSTRUCTIONS)} disabled={text === DEFAULT_SYNC_INSTRUCTIONS}>
            Reset to default
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!dirty || !text.trim()}
            onClick={() => {
              s.updateNotebook(nb.id, { instructions: text })
              onClose()
              s.toast('Instructions saved. They apply from your next message.')
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <p className="m-0 text-sm text-ink-2">
        How the assistant keeps your {nb.name.toLowerCase()}: how to word notes, what to ask about, what to leave out. Your client list is sent with every message, so you don't need to repeat it here.
      </p>
      <label htmlFor="nb-instructions" className="sr-only">Instructions</label>
      <textarea id="nb-instructions" rows={18} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className={cx(textareaClass, 'font-mono text-[13px]')} />
    </Modal>
  )
}

function ClientsDialog({ nb, onClose }: { nb: Notebook; onClose: () => void }) {
  const s = useStore()
  const [name, setName] = useState('')
  const active = nb.clients.filter((c) => !c.archived)
  const set = (clients: NotebookClient[]) => s.updateNotebook(nb.id, { clients })
  const add = () => {
    const n = name.trim()
    if (!n) return
    const existing = nb.clients.find((c) => c.name.toLowerCase() === n.toLowerCase())
    if (existing && !existing.archived) return s.toast(`${existing.name} is already in the list`, 'warn')
    set(existing ? nb.clients.map((c) => (c.id === existing.id ? { ...c, archived: false } : c)) : [...nb.clients, { id: uid('c'), name: n }])
    setName('')
  }
  return (
    <Modal title="Clients" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <p className="m-0 text-sm text-ink-2">Each client gets its own section every week. The assistant only files notes under these.</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {active.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <label htmlFor={`cl-${c.id}`} className="sr-only">Client name</label>
            <RenameInput id={`cl-${c.id}`} value={c.name} onCommit={(v) => set(nb.clients.map((x) => (x.id === c.id ? { ...x, name: v } : x)))} />
            <Button
              variant="danger"
              size="sm"
              className="min-h-11"
              onClick={() => {
                set(nb.clients.map((x) => (x.id === c.id ? { ...x, archived: true } : x)))
                s.toast(`Removed ${c.name}. Past notes keep it.`, 'ok', { label: 'Undo', run: () => s.updateNotebook(nb.id, { clients: nb.clients }) })
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <label htmlFor="cl-new" className="sr-only">New client</label>
        <input id="cl-new" data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a client" className={inputClass} />
        <Button type="submit" disabled={!name.trim()}>
          <Icon name="plus" />
          Add
        </Button>
      </form>
    </Modal>
  )
}

function RenameInput({ id, value, onCommit }: { id: string; value: string; onCommit: (v: string) => void }): ReactNode {
  const [v, setV] = useState(value)
  return <input id={id} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() && v.trim() !== value && onCommit(v.trim())} className={inputClass} />
}

