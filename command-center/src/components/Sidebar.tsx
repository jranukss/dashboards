import { useState } from 'react'
import { cycleEnd, daysLeft } from '../lib/cycle'
import { useStore } from '../state/store'
import { Dot, Icon } from './ui'
import type { IconName } from './ui'
import { cx } from '../lib/util'
import { dueSoonCount } from '../views/DueDates'

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const s = useStore()
  const [demoOpen, setDemoOpen] = useState(false)
  const [closedOpen, setClosedOpen] = useState(false)
  const go = (v: Parameters<typeof s.setView>[0]) => {
    s.setView(v)
    onNavigate?.()
  }
  const navItem = (active: boolean, icon: IconName, label: string, onClick: () => void, badge?: { n: number; label: string }, count?: number) => (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cx('flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm cursor-pointer', active ? 'bg-accent-tint font-semibold text-accent-ink' : 'text-ink-2 hover:bg-app')}
    >
      <Icon name={icon} />
      <span className="flex-1">{label}</span>
      {badge && badge.n > 0 && (
        <span className="rounded-full bg-[#FDE4E1] px-1.5 text-xs font-semibold text-danger" aria-label={`${badge.n} ${badge.label}`}>
          {badge.n}
        </span>
      )}
      {count !== undefined && (
        <span className="font-mono text-xs text-muted" aria-label={`${count} open`}>
          {count}
        </span>
      )}
    </button>
  )
  const due = dueSoonCount(s.activeTasks)

  return (
    <nav aria-label="Main" className="flex h-full w-full flex-col gap-6 overflow-y-auto border-r border-line bg-surface px-4 py-5">
      <div className="flex items-center gap-2.5 px-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-ink text-[13px] font-bold tracking-tight text-white">CC</span>
        <span className="text-base font-bold">Command Center</span>
      </div>

      <div className="flex flex-col gap-0.5">
        {navItem(s.view.name === 'home', 'home', 'Home', () => go({ name: 'home' }))}
        {navItem(s.view.name === 'due', 'calendar', 'Due dates', () => go({ name: 'due' }), { n: due, label: 'due today or overdue' })}
        {navItem(s.view.name === 'general', 'list', 'General tasks', () => go({ name: 'general' }), undefined, s.tasks.filter((t) => !t.projectId && t.status !== 'done').length)}
      </div>

      <div className="flex flex-col gap-0.5">
        <div className="px-2 pb-1.5 text-xs font-semibold tracking-wider text-muted uppercase">Notebooks</div>
        {s.notebooks.map((nb) => {
          const left = daysLeft(cycleEnd(s.now, nb.dueWeekday), s.now)
          const active = s.view.name === 'notebook' && s.view.notebookId === nb.id
          return (
            <button
              key={nb.id}
              type="button"
              onClick={() => go({ name: 'notebook', notebookId: nb.id })}
              aria-current={active ? 'page' : undefined}
              className={cx('flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm cursor-pointer', active ? 'bg-accent-tint font-semibold text-accent-ink' : 'text-ink-2 hover:bg-app')}
            >
              <Icon name="book" />
              <span className="min-w-0 flex-1 truncate">{nb.name}</span>
              <span className={cx('text-xs', left <= 1 ? 'font-semibold text-danger' : 'text-muted')}>{left === 0 ? 'due today' : left === 1 ? 'due tomorrow' : `due ${new Date(cycleEnd(s.now, nb.dueWeekday) + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })}`}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-col gap-0.5">
        <div className="px-2 pb-1.5 text-xs font-semibold tracking-wider text-muted uppercase">Projects</div>
        {s.activeProjects.map((p) => {
          const open = s.tasks.filter((t) => t.projectId === p.id && t.status !== 'done').length
          const waiting = s.tasks.filter((t) => t.projectId === p.id && t.status === 'waiting' && !t.session?.viewed).length
          const active = s.view.name === 'project' && s.view.projectId === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => go({ name: 'project', projectId: p.id })}
              aria-current={active ? 'page' : undefined}
              className={cx('flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm cursor-pointer', active ? 'bg-accent-tint font-semibold text-ink' : 'text-ink hover:bg-app')}
            >
              <Dot color={p.color} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {waiting > 0 && (
                <span className="rounded-full bg-wait-soft px-1.5 text-xs font-semibold text-wait-ink" aria-label={`${waiting} waiting for you`}>
                  {waiting}
                </span>
              )}
              <span className="font-mono text-xs text-muted" aria-label={`${open} open tasks`}>
                {open}
              </span>
            </button>
          )
        })}
        <button type="button" onClick={() => s.setDialog({ type: 'project' })} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-muted hover:bg-app cursor-pointer">
          <Icon name="plus" />
          New project
        </button>
        {s.closedProjects.length > 0 && (
          <>
            <button type="button" aria-expanded={closedOpen} onClick={() => setClosedOpen((o) => !o)} className="mt-1 flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-xs font-semibold text-muted hover:bg-app cursor-pointer">
              <span aria-hidden="true" className={cx('inline-block w-4 text-center transition-transform', closedOpen && 'rotate-90')}>
                ›
              </span>
              Archived projects
              <span className="ml-auto font-mono font-normal">{s.closedProjects.length}</span>
            </button>
            {closedOpen &&
              s.closedProjects.map((p) => {
                const active = s.view.name === 'project' && s.view.projectId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => go({ name: 'project', projectId: p.id })}
                    aria-current={active ? 'page' : undefined}
                    className={cx('flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm text-muted cursor-pointer', active ? 'bg-accent-tint font-semibold' : 'hover:bg-app')}
                  >
                    <span className="opacity-50">
                      <Dot color={p.color} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  </button>
                )
              })}
          </>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3 text-xs text-muted">
        <div className="flex items-center gap-2 px-2">
          <span className={`size-2 rounded-full ${s.live ? 'bg-[#1C8A57]' : 'bg-line-2'}`} aria-hidden="true" />
          {s.live ? 'Claude CLI connected · saving to data/' : 'Simulated Claude · saved in this browser'}
        </div>
        <div className="flex items-center gap-2 px-2">
          <span className="size-2 rounded-full bg-[#1C8A57]" aria-hidden="true" />
          Google Calendar via connector
        </div>
        <button type="button" aria-expanded={demoOpen} onClick={() => setDemoOpen((o) => !o)} className="mt-1 flex min-h-9 items-center gap-2 rounded-lg px-2 text-left hover:bg-app cursor-pointer">
          <Icon name="settings" size={14} />
          Prototype controls
        </button>
        {demoOpen && (
          <div className="cc-in flex flex-col gap-2 rounded-lg bg-app p-2.5">
            <label className="flex min-h-8 items-center gap-2 text-ink-2">
              <input type="checkbox" checked={s.simulate} onChange={(e) => s.setSimulate(e.target.checked)} className="size-4 accent-accent" />
              Simulate Claude sessions
            </label>
            <button
              type="button"
              onClick={() => {
                s.resetDemo()
                s.toast('Sample data restored')
              }}
              className="min-h-8 rounded-md border border-line-2 bg-surface px-2 text-left font-semibold text-ink hover:bg-app cursor-pointer"
            >
              Reset sample data
            </button>
            <p className="m-0 leading-snug">This prototype uses sample data and a Claude simulator. Changes are saved in this browser.</p>
          </div>
        )}
      </div>
    </nav>
  )
}
