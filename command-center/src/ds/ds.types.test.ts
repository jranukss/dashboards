import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import type * as DS from '../../../design/system/project/components/index'
import { Button, type ButtonProps } from './atoms/Button'
import { Choice, type ChoiceProps } from './atoms/Choice'
import { Prose, type ProseProps } from './atoms/Prose'
import { SessionBadge, type SessionBadgeProps } from './atoms/SessionBadge'
import { ActivityGroup, type ActivityGroupProps, type ActivityItem } from './molecules/ActivityGroup'
import { CodeBlock, type CodeBlockProps } from './molecules/CodeBlock'
import { SessionNote, type SessionNoteProps } from './molecules/SessionNote'
import { SessionRow, type SessionRowProps } from './molecules/SessionRow'
import { ColorDot, type ColorDotProps } from './atoms/ColorDot'
import { DateInput, type DateInputProps } from './atoms/DateInput'
import { Icon, type IconProps } from './atoms/Icon'
import { IconButton, type IconButtonProps } from './atoms/IconButton'
import { Kbd, type KbdProps } from './atoms/Kbd'
import { LiveDot, type LiveDotProps } from './atoms/LiveDot'
import { Select, type SelectProps } from './atoms/Select'
import { Skeleton, type SkeletonProps } from './atoms/Skeleton'
import { StatusBadge, type StatusBadgeProps } from './atoms/StatusBadge'
import { Swatch, type SwatchProps } from './atoms/Swatch'
import { Tag, type TagProps } from './atoms/Tag'
import { TextArea, type TextAreaProps } from './atoms/TextArea'
import { TextInput, type TextInputProps } from './atoms/TextInput'
import { icons, type IconName } from './icons'
import { AppShell, type AppShellProps } from './organisms/AppShell'
import { Dialog, type DialogProps } from './organisms/Dialog'
import { Drawer, type DrawerProps } from './organisms/Drawer'
import { CommandTrigger, type CommandTriggerProps } from './molecules/CommandTrigger'
import { ChatMessage, type ChatMessageProps } from './molecules/ChatMessage'
import { Combobox, type ComboboxOption, type ComboboxProps } from './molecules/Combobox'
import { DueRow, type DueRowProps } from './molecules/DueRow'
import { EmptyState, type EmptyStateProps } from './molecules/EmptyState'
import { Field, type FieldProps } from './molecules/Field'
import { MeetingRow, type MeetingRowProps } from './molecules/MeetingRow'
import { Menu, type MenuItem, type MenuProps } from './molecules/Menu'
import { NavItem, type NavItemProps } from './molecules/NavItem'
import { Segmented, type SegmentedProps } from './molecules/Segmented'
import { StatTile, type StatTileProps } from './molecules/StatTile'
import { StatusBar, type StatusBarProps } from './molecules/StatusBar'
import { SwatchGroup, type SwatchGroupProps } from './molecules/SwatchGroup'
import { Tabs, type TabsProps } from './molecules/Tabs'
import { TaskCard, type TaskCardProps } from './molecules/TaskCard'
import { Toast, type ToastProps } from './molecules/Toast'
import { Banner, type BannerProps } from './organisms/Banner'
import { Board, type BoardProps } from './organisms/Board'
import { BoardColumn, type BoardColumnProps } from './organisms/BoardColumn'
import { Composer, type ComposerProps, type PermissionMode } from './organisms/Composer'
import { PermissionCard, type PermissionCardProps } from './organisms/PermissionCard'
import { QuestionCard, type QuestionCardProps } from './organisms/QuestionCard'
import { SessionHeader, type SessionHeaderProps } from './organisms/SessionHeader'
import { SessionLog, type SessionLogProps } from './organisms/SessionLog'
import { PageHeader, type PageHeaderProps } from './organisms/PageHeader'
import { ProjectCard, type ProjectCardProps } from './organisms/ProjectCard'
import { Sidebar, type SidebarProject, type SidebarProps } from './organisms/Sidebar'
import { AgendaPanel, type AgendaPanelProps } from './organisms/AgendaPanel'
import { AttentionPanel, type AttentionItem, type AttentionPanelProps } from './organisms/AttentionPanel'
import { TerminalPane, type TerminalPaneProps } from './organisms/TerminalPane'
import { StartupNotice, type StartupNoticeProps } from './organisms/StartupNotice'
import { ChatPanel, type ChatPanelProps } from './organisms/ChatPanel'
import { ClaudeWorkingPanel, type ClaudeWorkingItem, type ClaudeWorkingPanelProps } from './organisms/ClaudeWorkingPanel'
import { ClientNotes, type ClientNotesProps } from './organisms/ClientNotes'

/*
 * AC 2: the props of the ported components match design/system/project/components/index.d.ts
 * (1792460871-f248), for the T03.02 and T03.03 atoms. `tsc -b` (npm run typecheck) fails if either side drifts: every type below
 * must be assignable both ways with the same prop names, and the samples typed from the d.ts must be accepted by the port.
 */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
/** Assignable both ways and the same prop names (an extra optional prop is assignable, so names are compared too). */
type Same<A, B> = Mutual<A, B> extends true ? Mutual<keyof A, keyof B> : false
const same = <T extends true>(): T | undefined => undefined

same<Same<IconName, DS.IconName>>()
same<Same<IconProps, DS.IconProps>>()
// TR-024: Button and IconButton gained `disabledReason` (T13.06) before design/system index.d.ts has it; drop the Omits once it does.
same<Same<Omit<ButtonProps, 'disabledReason'>, DS.ButtonProps>>()
same<Same<Omit<IconButtonProps, 'disabledReason'>, DS.IconButtonProps>>()
same<Same<StatusBadgeProps, DS.StatusBadgeProps>>()
same<Same<TagProps, DS.TagProps>>()
same<Same<ColorDotProps, DS.ColorDotProps>>()
same<Same<LiveDotProps, DS.LiveDotProps>>()
same<Same<KbdProps, DS.KbdProps>>()
same<Same<TextInputProps, DS.TextInputProps>>()
same<Same<TextAreaProps, DS.TextAreaProps>>()
same<Same<SelectProps, DS.SelectProps>>()
// TR-019: Swatch gained `title` and SwatchGroup `disabledTitle` (T05.06) before design/system index.d.ts has them; drop the Omits once it does.
same<Same<Omit<SwatchProps, 'title'>, DS.SwatchProps>>()
same<Same<DateInputProps, DS.DateInputProps>>()
same<Same<SkeletonProps, DS.SkeletonProps>>()
same<Same<FieldProps, DS.FieldProps>>()
same<Same<SegmentedProps, DS.SegmentedProps>>()
same<Same<Omit<SwatchGroupProps, 'disabledTitle'>, DS.SwatchGroupProps>>()
same<Same<ComboboxOption, DS.ComboboxOption>>()
same<Same<ComboboxProps, DS.ComboboxProps>>()
same<Same<MenuItem, DS.MenuItem>>()
same<Same<MenuProps, DS.MenuProps>>()
same<Same<TabsProps, DS.TabsProps>>()
same<Same<NavItemProps, DS.NavItemProps>>()
same<Same<StatTileProps, DS.StatTileProps>>()
same<Same<StatusBarProps, DS.StatusBarProps>>()
same<Same<MeetingRowProps, DS.MeetingRowProps>>()
same<Same<DueRowProps, DS.DueRowProps>>()
same<Same<EmptyStateProps, DS.EmptyStateProps>>()
same<Same<CommandTriggerProps, DS.CommandTriggerProps>>()
same<Same<TaskCardProps, DS.TaskCardProps>>()
// TR-022: ChatMessage gained undoDisabled and undoTitle (T10.08) before design/system index.d.ts has them; drop the Omit once it does.
same<Same<Omit<ChatMessageProps, 'undoDisabled' | 'undoTitle'>, DS.ChatMessageProps>>()
// TR-015: Toast gained actionDisabled and actionTitle (T04.05) before design/system index.d.ts has them; drop the Omit once it does.
same<Same<Omit<ToastProps, 'actionDisabled' | 'actionTitle'>, DS.ToastProps>>()
same<Same<SidebarProject, DS.SidebarProject>>()
same<Same<SidebarProps, DS.SidebarProps>>()
same<Same<PageHeaderProps, DS.PageHeaderProps>>()
same<Same<ProjectCardProps, DS.ProjectCardProps>>()
same<Same<BannerProps, DS.BannerProps>>()
same<Same<BoardColumnProps, DS.BoardColumnProps>>()
same<Same<BoardProps, DS.BoardProps>>()
same<Same<AgendaPanelProps, DS.AgendaPanelProps>>()
// T16.11: AttentionItem `kind` also takes 'stopped' (C-HOME-3), which index.d.ts lacks; the other props and the two design kinds match.
same<Same<Omit<AttentionItem, 'kind'>, Omit<DS.AttentionItem, 'kind'>>>()
same<Same<Exclude<AttentionItem['kind'], 'stopped'>, DS.AttentionItem['kind']>>()
same<Same<Omit<AttentionPanelProps, 'items'>, Omit<DS.AttentionPanelProps, 'items'>>>()
same<Same<ClaudeWorkingItem, DS.ClaudeWorkingItem>>()
same<Same<ClaudeWorkingPanelProps, DS.ClaudeWorkingPanelProps>>()
// T10.03: ChatPanel gained sendDisabled and sendTitle (CANNOT_SAVE_REASON), and T08.02 typeWhileBusy (the text stays editable while Claude replies), before design/system index.d.ts has them (TR-021 for sendDisabled and sendTitle, TR-026 for typeWhileBusy; both not sent yet), and T07.07 prepended (earlier messages loaded above are not a new message; TR-032, not sent); drop the Omit once index.d.ts has them.
same<Same<Omit<ChatPanelProps, 'sendDisabled' | 'sendTitle' | 'typeWhileBusy' | 'prepended'>, DS.ChatPanelProps>>()
// TR-017: ClientNotes gained `label` (T10.01) before design/system index.d.ts has it; drop the Omit once it does.
same<Same<Omit<ClientNotesProps, 'label'>, DS.ClientNotesProps>>()
// T16.01: the v2 session atoms.
same<Same<ChoiceProps, DS.ChoiceProps>>()
same<Same<SessionBadgeProps, DS.SessionBadgeProps>>()
same<Same<ProseProps, DS.ProseProps>>()
same<Same<CodeBlockProps, DS.CodeBlockProps>>()
same<Same<PermissionCardProps, DS.PermissionCardProps>>()
same<Same<QuestionCardProps, DS.QuestionCardProps>>()
same<Same<PermissionMode, DS.PermissionMode>>()
same<Same<ComposerProps, DS.ComposerProps>>()
// SessionHeader adds `onCancel` (Escape in the title field, AC 8 of T16.09): the bundle leaves Escape to the app and has no prop for it.
// TR-042: SessionHeader gained `disabledViews` and `hideView` (T16.02) before design/system index.d.ts has it; drop the Omit once it does.
same<Same<Omit<SessionHeaderProps, 'onCancel' | 'disabledViews' | 'hideView'>, DS.SessionHeaderProps>>()
same<Same<SessionLogProps, DS.SessionLogProps>>()
same<Same<ActivityItem, DS.ActivityItem>>()
same<Same<ActivityGroupProps, DS.ActivityGroupProps>>()
same<Same<SessionNoteProps, DS.SessionNoteProps>>()
same<Same<SessionRowProps, DS.SessionRowProps>>()
same<Same<TerminalPaneProps, DS.TerminalPaneProps>>()
same<Same<StartupNoticeProps, DS.StartupNoticeProps>>()

const samples = {
  icon: { name: 'alert', size: 12, strokeWidth: 1.5, label: 'Overdue', className: 'x' } satisfies DS.IconProps,
  button: { variant: 'primary', size: 'lg', icon: 'play', iconAfter: 'chevronDown', href: '/x', target: '_blank', rel: 'noopener', loading: true, children: 'Start in Claude' } satisfies DS.ButtonProps,
  iconButton: { icon: 'close', label: 'Close', variant: 'ghost', size: 'sm', loading: false, disabled: true } satisfies DS.IconButtonProps,
  statusBadge: { status: 'waiting', children: 'Waiting', className: 'x' } satisfies DS.StatusBadgeProps,
  tag: { tone: 'outline', mono: true, icon: 'book', title: 'CLAUDE.md', children: 'CLAUDE.md' } satisfies DS.TagProps,
  colorDot: { color: 'teal', size: 12, faded: true } satisfies DS.ColorDotProps,
  liveDot: { tone: 'waiting', pulse: true } satisfies DS.LiveDotProps,
  kbd: { children: 'Ctrl K' } satisfies DS.KbdProps,
}

const formSamples = {
  textInput: { id: 'title', placeholder: 'Fix the login redirect', invalid: true, maxLength: 200, readOnly: false } satisfies DS.TextInputProps,
  textArea: { rows: 4, invalid: false, disabled: true, defaultValue: 'Details' } satisfies DS.TextAreaProps,
  select: { options: ['Pending', { value: 'progress', label: 'In progress' }], invalid: true, defaultValue: 'progress' } satisfies DS.SelectProps,
  swatch: { color: 'teal', selected: true, label: 'Teal', onClick: () => {}, onKeyDown: () => {}, tabIndex: 0, disabled: false, className: 'x' } satisfies DS.SwatchProps,
  dateInput: { id: 'due', value: '2026-10-23', onChange: () => {}, onClear: () => {}, clearLabel: 'Clear', invalid: true, disabled: false } satisfies DS.DateInputProps,
  skeleton: { lines: 2, width: '40%', height: 12, className: 'x' } satisfies DS.SkeletonProps,
}

test('T03.02 the sample props from index.d.ts render through the ported atoms', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(Icon, samples.icon),
      createElement(Button, samples.button),
      createElement(IconButton, samples.iconButton),
      createElement(StatusBadge, samples.statusBadge),
      createElement(Tag, samples.tag),
      createElement(ColorDot, samples.colorDot),
      createElement(LiveDot, samples.liveDot),
      createElement(Kbd, samples.kbd),
    ),
  )
  for (const cls of ['cc-icon', 'cc-btn--primary', 'cc-btn--icon', 'cc-badge--waiting', 'cc-tag--outline', 'cc-dot', 'cc-live--pulse', 'cc-kbd']) {
    expect(html).toContain(cls)
  }
})

test('T03.03 the sample props from index.d.ts render through the ported atoms', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(TextInput, formSamples.textInput),
      createElement(TextArea, formSamples.textArea),
      createElement(Select, formSamples.select),
      createElement(Swatch, formSamples.swatch),
      createElement(DateInput, formSamples.dateInput),
      createElement(Skeleton, formSamples.skeleton),
    ),
  )
  for (const cls of ['cc-input', 'cc-textarea', 'cc-select', 'cc-swatch', 'cc-date', 'cc-skel__bar', 'aria-invalid="true"', 'aria-checked="true"', 'aria-label="Clear due date"']) {
    expect(html).toContain(cls)
  }
})

const moleculeSamples = {
  field: { label: 'Title', htmlFor: 'title', hint: 'Up to 200 characters.', error: 'Give the task a title.', children: createElement(TextInput, { id: 'title' }), className: 'x' } satisfies DS.FieldProps,
  segmented: { options: [{ value: 'low', label: 'Low' }, { value: 'high', label: 'High' }], value: 'high', defaultValue: 'low', onChange: () => {}, label: 'Priority', disabled: false, className: 'x' } satisfies DS.SegmentedProps,
  swatchGroup: { value: 'teal', defaultValue: 'rose', onChange: () => {}, label: 'Color', colors: ['teal', 'rose'], disabled: false, id: 'colors', className: 'x' } satisfies DS.SwatchGroupProps,
  combobox: { options: ['Acme', { value: 'p2', label: 'Globex', color: 'rose' }], value: 'p2', defaultValue: 'Acme', onChange: () => {}, placeholder: 'Find', emptyText: 'No project matches', id: 'proj', disabled: false, defaultOpen: true, openOnFocus: true, 'aria-describedby': 'hint', className: 'x' } satisfies DS.ComboboxProps,
  menu: {
    label: 'Move task', icon: 'grip', children: undefined, align: 'end', showLabel: true, placement: 'up', disabled: false, triggerLabel: 'Move task, options', variant: 'ghost', size: 'sm', defaultOpen: true, triggerTitle: 'Drag to move', triggerRole: 'draggable', triggerClassName: 'g', onTriggerKeyDown: () => {}, id: 'm', className: 'x',
    items: [{ heading: 'Move to' }, { label: 'Done', icon: 'check', hint: 'D', onSelect: () => {}, danger: true, disabled: false }, { label: 'Ask', desc: 'Asks first', checked: true }, { separator: true }],
  } satisfies DS.MenuProps,
  tabs: { tabs: [{ id: 'board', label: 'Board', count: 5, countLabel: 'open tasks', href: '/p/x' }, { id: 'context', label: 'Context' }], active: 'board', onChange: () => {}, label: 'Project sections', className: 'x' } satisfies DS.TabsProps,
  navItem: { label: 'Due dates', icon: 'calendar', color: 'teal', meta: 2, metaLabel: 'due today or overdue', metaTone: 'danger', active: true, href: '/due', onClick: () => {}, expanded: true, controls: 'sub', muted: true, faded: true, title: 'Due dates', className: 'x' } satisfies DS.NavItemProps,
}

/** The whole page as markup: an open Menu draws its list in a portal on the body, which the server renderer cannot do. */
function inBody(el: ReturnType<typeof createElement>) {
  render(el)
  return document.body.innerHTML
}

test('T03.04 the sample props from index.d.ts render through the ported molecules', () => {
  const html = inBody(
    createElement('div', null,
      createElement(Field, moleculeSamples.field),
      createElement(Segmented, moleculeSamples.segmented),
      createElement(SwatchGroup, moleculeSamples.swatchGroup),
      createElement(Combobox, moleculeSamples.combobox),
      createElement(Menu, moleculeSamples.menu),
      createElement(Tabs, moleculeSamples.tabs),
      createElement(NavItem, moleculeSamples.navItem),
    ),
  )
  for (const cls of ['cc-field--invalid', 'cc-seg', 'cc-swatches', 'cc-combo__list', 'cc-menu__list--end', 'cc-tabs', 'cc-nav', 'role="combobox"', 'role="radiogroup"', 'aria-haspopup="menu"', 'aria-current="page"']) {
    expect(html).toContain(cls)
  }
})

const displaySamples = {
  statTile: { status: 'waiting', count: 1, pulse: true, label: 'Waiting for you', srLabel: 'Waiting for you', loading: false, className: 'x' } satisfies DS.StatTileProps,
  statusBar: { counts: { progress: 1, review: 4 }, size: 'lg', label: '1 in progress, 4 in review', className: 'x' } satisfies DS.StatusBarProps,
  meetingRow: { time: '14:30', end: '15:00', title: 'Acme weekly sync', meta: '30 min', joinUrl: 'https://meet.example.com/a', next: true, startsIn: 'Now', now: true, className: 'x' } satisfies DS.MeetingRowProps,
  dueRow: { day: '24', month: 'Oct · Sat', title: 'Send the proposal', project: { name: 'Acme', color: 'teal' }, status: 'progress', relative: '2 d late', late: true, fullDate: 'Sat Oct 24', label: 'Custom', onClick: () => {}, className: 'x' } satisfies DS.DueRowProps,
  emptyState: { title: 'No projects yet', children: 'Projects appear here.', icon: 'folder', action: 'New project', actionIcon: 'plus', actionVariant: 'secondary', onAction: () => {}, headingLevel: 2, compact: true, className: 'x' } satisfies DS.EmptyStateProps,
  commandTrigger: { placeholder: 'Tell Claude what to do', shortcut: 'Ctrl K', onClick: () => {}, disabled: true, disabledReason: 'Claude CLI not found', className: 'x' } satisfies DS.CommandTriggerProps,
}

test('T03.05 the sample props from index.d.ts render through the ported display molecules', () => {
  const html = inBody(
    createElement('div', null,
      createElement(StatTile, displaySamples.statTile),
      createElement(StatusBar, displaySamples.statusBar),
      createElement(MeetingRow, displaySamples.meetingRow),
      createElement(DueRow, displaySamples.dueRow),
      createElement(EmptyState, displaySamples.emptyState),
      createElement(CommandTrigger, displaySamples.commandTrigger),
    ),
  )
  for (const cls of ['cc-stat', 'cc-live--pulse', 'cc-bar--lg', 'role="img"', 'cc-meet--next', 'cc-meet__soon--now', 'cc-due__rel--late', 'cc-empty--compact', '<h2', 'cc-cmd', 'aria-describedby']) {
    expect(html).toContain(cls)
  }
})

const cardSamples = {
  taskCard: {
    id: 't1', title: 'Respond to the review', status: 'waiting', claude: true, live: 'Waiting for you', liveTone: 'waiting', livePulse: true, question: 'Which provider?', project: { name: 'Acme', color: 'teal' },
    due: 'Oct 19', dueState: 'late', dueLate: '2 d late', priority: 'high', action: 'respond', actionLoading: false, onOpen: () => {}, onAction: () => {}, onGripKeyDown: () => {},
    moveMenu: [{ heading: 'Move' }, { label: 'Move to top', onSelect: () => {} }], moveMenuOpen: true, readOnly: false, dragging: true, loading: false, className: 'x',
  } satisfies DS.TaskCardProps,
  chatMessage: { from: 'claude', time: '14:02', children: 'Fixed.', filed: { client: 'Acme', text: 'Ask about the invoice' }, undo: true, undone: false, onUndo: () => {}, failed: true, onRetry: () => {}, final: true, className: 'x' } satisfies DS.ChatMessageProps,
  toast: { tone: 'warning', children: 'Claude needs an answer', action: 'Respond', onAction: () => {}, shortcut: 'Ctrl Z', onClose: null, icon: 'alert', className: 'x' } satisfies DS.ToastProps,
}

test('T03.06 the sample props from index.d.ts render through TaskCard, ChatMessage and Toast', () => {
  const html = inBody(
    createElement('div', null,
      createElement(TaskCard, cardSamples.taskCard),
      createElement(ChatMessage, cardSamples.chatMessage),
      createElement(Toast, cardSamples.toast),
    ),
  )
  for (const cls of ['cc-task--dragging', 'cc-task__due--late', 'cc-prio', 'aria-roledescription="draggable"', 'aria-haspopup="menu"', 'cc-msg--final', 'cc-msg__failed', 'cc-msg__filed', 'cc-toast--warning', 'role="alert"', 'aria-keyshortcuts="Control+Z"']) {
    expect(html).toContain(cls)
  }
})

const organismSamples = {
  sidebar: {
    active: 'acme', title: 'Command Center', archivedOpen: true, settings: true, settingsHref: '/settings', dueMeta: 2, generalCount: 4, onNewProject: () => {}, className: 'x',
    nav: [{ id: 'due', label: 'Due dates', icon: 'calendar', meta: 2, metaTone: 'danger', metaLabel: 'due today or overdue', href: '/due' }],
    projects: [{ id: 'acme', name: 'Acme portal', color: 'teal', count: 5, href: '/p/acme' }],
    archived: [{ id: 'old', name: 'Old site', color: 'rose', href: '/p/old' }],
    notebooks: [{ id: 'weekly', label: 'Weekly sync notes', meta: 'Week 43', href: '/weekly' }],
    status: [{ label: 'Claude CLI 2.1', ok: true, href: '/settings#machine' }],
  } satisfies DS.SidebarProps,
  pageHeader: {
    title: 'Playground', color: 'green', faded: true, crumbs: [{ label: 'Home', href: '/' }, { label: 'Playground' }], eyebrow: 'Project', meta: 'Saved', actions: 'Add task', size: 'xl', className: 'x',
  } satisfies DS.PageHeaderProps,
  projectCard: { name: 'Playground', color: 'green', path: 'Documents\\playground', fullPath: 'C:\\Documents\\playground', counts: { progress: 1, review: 4 }, hadTasks: true, summary: '1 in progress', href: '/p/playground', loading: false, className: 'x' } satisfies DS.ProjectCardProps,
  boardColumn: { status: 'done', count: 2, children: 'Cards', addable: true, onAdd: () => {}, addLabel: 'Add task to Playground', empty: 'Nothing yet', olderCount: 3, olderOpen: true, onShowOlder: () => {}, dropTarget: true, loading: false, readOnly: false, className: 'x' } satisfies DS.BoardColumnProps,
  board: {
    columns: [{ status: 'pending', tasks: [{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Bravo' }], olderCount: 1, olderOpen: false, onShowOlder: () => {}, dropTarget: true }, { status: 'done', tasks: [] }],
    onOpenTask: () => {}, onTaskAction: () => {}, onMove: () => {}, onAdd: () => {}, addLabel: 'Add task to Playground', empty: 'No tasks yet', loading: false, readOnly: false, className: 'x',
  } satisfies DS.BoardProps,
  banner: { title: 'Archived.', children: 'Read-only.', tone: 'accent', icon: 'archive', action: 'Unarchive project', urgent: false, onClose: () => {}, closeLabel: 'Close notice', className: 'x' } satisfies DS.BannerProps,
}

test('T03.07 the sample props from index.d.ts render through the ported organisms', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(Sidebar, organismSamples.sidebar),
      createElement(PageHeader, organismSamples.pageHeader),
      createElement(ProjectCard, organismSamples.projectCard),
      createElement(Banner, organismSamples.banner),
      createElement(BoardColumn, organismSamples.boardColumn),
      createElement(Board, organismSamples.board),
    ),
  )
  for (const cls of ['aria-label="Main"', 'aria-expanded="true"', 'cc-nav__meta--danger', 'cc-side__ok', 'aria-label="Breadcrumb"', 'aria-current="page"', 'display-xl', 'cc-head__title--faded', 'cc-proj', 'cc-proj__path', 'cc-banner--accent', 'aria-label="Close notice"', 'cc-lane--target', 'aria-label="Done, 2 tasks"', 'Hide older (3)', 'cc-board', 'aria-label="Pending, 2 tasks"']) {
    expect(html).toContain(cls)
  }
})

const panelSamples = {
  agendaPanel: { meetings: [{ time: '14:30', title: 'Acme weekly sync', next: true }], title: 'Rest of today', source: 'Updated 14:02', state: 'stale', refreshing: true, onRefresh: () => {}, loading: false, className: 'x' } satisfies DS.AgendaPanelProps,
  attentionPanel: {
    items: [{ id: 'a', title: 'Choose the SSO provider', project: { name: 'Acme', color: 'teal' }, question: 'Okta or Auth0?', asked: 'asked 2 min ago', long: true, expanded: true, onToggle: () => {}, onOpen: () => {}, onRespond: () => {} }],
    pulse: true, limit: 3, showAll: true, onShowAll: () => {}, loading: false, className: 'x',
  } satisfies DS.AttentionPanelProps,
  claudeWorkingPanel: {
    items: [{ id: 'w', title: 'Fix the login redirect', project: 'Acme', color: 'teal', running: '6 min', activity: 'Editing', href: '/t/1', onOpen: () => {} }],
    pulse: true, title: 'Running now', limit: 3, showAll: true, onShowAll: () => {}, loading: false, className: 'x',
  } satisfies DS.ClaudeWorkingPanelProps,
  chatPanel: {
    title: 'Claude', description: 'Ask', messages: [{ from: 'assistant', time: '14:01', text: 'Done', filed: { client: 'Acme', text: 'Note' }, undone: false, onUndo: () => {}, failed: true, onRetry: () => {}, final: true }],
    placeholder: 'Write', hint: 'Enter sends', sendLabel: 'Send', inputId: 'c', inputLabel: 'Message', value: '', onChange: () => {}, onSend: () => {}, busy: true, busyText: 'Replying', emptyText: 'Empty', readOnly: false, className: 'x',
  } satisfies DS.ChatPanelProps,
  clientNotes: { client: 'Acme', notes: [{ text: 'Invoice', date: 'Fri, Oct 16', onEdit: () => {} }], editingIndex: 0, editor: createElement('textarea'), emptyText: 'None', readOnly: false, className: 'x' } satisfies DS.ClientNotesProps,
}

test('T03.09 the sample props from index.d.ts render through the ported panels', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(AgendaPanel, panelSamples.agendaPanel),
      createElement(AttentionPanel, panelSamples.attentionPanel),
      createElement(ClaudeWorkingPanel, panelSamples.claudeWorkingPanel),
      createElement(ChatPanel, panelSamples.chatPanel),
      createElement(ClientNotes, panelSamples.clientNotes),
    ),
  )
  for (const cls of ['cc-panel__foot--stale', 'cc-meet--next', 'cc-attn__item', 'aria-expanded="true"', 'cc-work__row', 'role="log"', 'cc-msg--final', 'cc-chat__busy', 'cc-notes__item--editing']) {
    expect(html).toContain(cls)
  }
})

test('T03.02 and T16.01 the icon set is the 37 names of CC.icons', () => {
  expect(icons).toHaveLength(37)
  expect(icons).toEqual(expect.arrayContaining(['settings', 'stop', 'alert', 'chevronDown', 'spark', 'lock', 'file', 'arrowDown', 'question', 'pause']))
})

test('T16.01 the sample props from index.d.ts render through Choice, SessionBadge, Prose and CodeBlock', () => {
  const choice = { label: 'Keep', description: 'Stay here', type: 'checkbox', name: 'g', value: 'a', defaultChecked: true, disabled: false, onChange: () => {}, children: 'Below', id: 'c', className: 'x' } satisfies DS.ChoiceProps
  const badge = { state: 'waiting', children: 'Waiting', pulse: true, className: 'x' } satisfies DS.SessionBadgeProps
  const prose = { children: 'Text', className: 'x' } satisfies DS.ProseProps
  const code = { code: 'a', language: 'ts', onCopy: () => {}, className: 'x' } satisfies DS.CodeBlockProps
  const html = renderToStaticMarkup(
    createElement('div', null, createElement(Choice, choice), createElement(SessionBadge, badge), createElement(Prose, prose), createElement(CodeBlock, code)),
  )
  for (const cls of ['cc-choice__mark--box', 'aria-describedby="c-d"', 'cc-badge--s-waiting', 'cc-live--pulse', 'cc-prose', 'cc-code__pre', 'Code: ts; use arrow keys to scroll']) {
    expect(html).toContain(cls)
  }
})

// TR-033: Dialog gained closeReason (T13.08) before design/system index.d.ts has it (not sent); drop the Omit once it does.
same<Same<Omit<DialogProps, 'closeReason'>, DS.DialogProps>>()
same<Same<DrawerProps, DS.DrawerProps>>()
same<Same<AppShellProps, DS.AppShellProps>>()

const overlaySamples = {
  dialog: {
    title: 'Delete Playground?', description: 'Its tasks go too.', children: 'Body', footer: 'Footer', open: true, inline: true, size: 'confirm', width: 500, role: 'alertdialog', bare: false,
    error: 'The server refused.', onClose: () => {}, id: 'd', className: 'x',
  } satisfies DS.DialogProps,
  drawer: { title: 'Fix the login copy', titleAction: 'Edit', eyebrow: 'In progress', children: 'Body', footer: 'Footer', open: true, inline: true, loading: false, onClose: () => {}, id: 'w', className: 'x' } satisfies DS.DrawerProps,
  appShell: { sidebar: createElement('nav'), children: 'Page', banner: 'Banner', theme: 'dark', title: 'Command Center', menuOpen: true, onMenuToggle: (_open: boolean) => {}, className: 'x' } satisfies DS.AppShellProps,
}

test('T03.10 the sample props from index.d.ts render through the ported Dialog, Drawer and AppShell', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(Dialog, overlaySamples.dialog),
      createElement(Drawer, overlaySamples.drawer),
      createElement(AppShell, overlaySamples.appShell),
    ),
  )
  for (const cls of ['role="alertdialog"', 'cc-dialog__error', 'cc-drawer--inline', 'cc-shell--menu', 'data-theme="dark"', 'Skip to content']) {
    expect(html).toContain(cls)
  }
})

test('T16.08 the sample props from index.d.ts render through PermissionCard and QuestionCard', () => {
  const perm = {
    state: 'pending', kind: 'edit', title: 'Claude wants to edit a file', what: 'Edit calc.py?', tool: 'Edit', summary: 'Why', path: 'calc.py',
    diff: { file: 'calc.py', added: 1, removed: 1, lines: [{ t: 'del', n: 1, text: 'a' }, { t: 'add', n: 1, text: 'b' }] },
    rule: 'edits in calc.py', ruleScope: 'this folder', note: '', onNoteChange: () => {}, noteOpen: true, onNoteOpen: () => {},
    onAllow: () => {}, onAlways: () => {}, onAllowAsk: () => {}, onDeny: () => {}, disabled: false, allowLabel: 'Allow', denyLabel: 'No', busy: false,
    docked: true, time: '10:42', id: 'p', className: 'x',
  } satisfies DS.PermissionCardProps
  const question = {
    questions: [{ id: 'q', header: 'H', question: 'Which?', multi: true, options: [{ label: 'A', description: 'a' }, { label: 'B' }] }],
    answers: { q: { values: ['A'], other: '' } }, onChange: () => {}, onSubmit: () => {}, state: 'pending', busy: false, title: 'Asking', docked: true, time: '10:42', id: 'q', className: 'x',
  } satisfies DS.QuestionCardProps
  const html = renderToStaticMarkup(createElement('div', null, createElement(PermissionCard, perm), createElement(QuestionCard, question)))
  for (const cls of ['cc-prompt--permission', 'cc-prompt--docked', 'cc-diff__line--add', 'cc-prompt__rule', 'cc-prompt__head', 'cc-prompt__scroll', 'cc-prompt__foot', 'cc-prompt__actions', 'cc-prompt--question', 'cc-q__legend', 'cc-q__opts', 'Choose all that apply']) {
    expect(html).toContain(cls)
  }
})

test('T16.07 the sample props from index.d.ts render through ActivityGroup, SessionNote, SessionRow and the plain ChatMessage', () => {
  const group = {
    items: [
      { id: 'a', kind: 'run', label: 'Ran npm test', state: 'failed', detail: 'output', open: true },
      { kind: 'think', label: 'Thought for 8 s', state: 'done', detail: 'hmm' },
      { kind: 'edit', label: 'Editing calc.py', state: 'running' },
    ],
    summary: 'Three steps', time: '10:42', defaultOpen: true, onToggle: () => {}, id: 'g', className: 'x',
  } satisfies DS.ActivityGroupProps
  const note = { kind: 'error', title: 'Title', hint: 'Hint', icon: 'alert', action: createElement('button', null, 'Try again'), children: 'Text', className: 'x' } satisfies DS.SessionNoteProps
  const row = { title: 'Fix login copy', state: 'waiting', view: 'terminal', owner: { label: 'Playground', color: 'teal' }, line: 'Run npm test?', time: '2 min', href: '/s/1', onOpen: () => {}, className: 'x' } satisfies DS.SessionRowProps
  const msg = { from: 'claude', variant: 'plain', streaming: true, time: '10:42', children: 'Hi' } satisfies DS.ChatMessageProps
  const html = renderToStaticMarkup(createElement('div', null, createElement(ActivityGroup, group), createElement(SessionNote, note), createElement(SessionRow, row), createElement(ChatMessage, msg)))
  for (const cls of ['cc-act--running', 'cc-act__rowbtn', 'cc-act__detail', 'cc-act__state--failed', 'role="alert"', 'cc-note--error', 'cc-srow__view', 'cc-badge--s-waiting', 'cc-msg--plain', 'cc-prose', 'aria-busy="true"']) {
    expect(html).toContain(cls)
  }
})

test('T16.11 the sample props from index.d.ts render through TerminalPane, StartupNotice and the tagged AttentionPanel', () => {
  const pane = { state: 'exited', children: createElement('pre', null, '$'), leaveKey: 'Cmd+] or Cmd+[', exitCode: 0, reason: 'r', onRestart: () => {}, onRetry: () => {}, onCopy: () => {}, copyDisabled: true, pasteHint: 'Copy: Cmd C', label: 'Claude terminal', id: 't', className: 'x' } satisfies DS.TerminalPaneProps
  const notice = { title: 'Title', children: 'Text', reason: 'Reason', logPath: '/log', onCopyPath: () => {}, actions: createElement('button', null, 'Try again'), icon: 'alert', className: 'x' } satisfies DS.StartupNoticeProps
  const panel = { items: [{ title: 'Run npm test?', kind: 'permission' }, { title: 'Choose', kind: 'question' }], countLabel: '2 waiting' } satisfies DS.AttentionPanelProps
  const html = renderToStaticMarkup(createElement('div', null, createElement(TerminalPane, pane), createElement(StartupNotice, notice), createElement(AttentionPanel, panel)))
  for (const cls of ['cc-term--exited', 'cc-term__bar', 'cc-term__screen', 'cc-term__status', 'cc-term__hint', 'cc-notice__card', 'cc-notice__icon', 'cc-notice__reason', 'cc-notice__log', 'cc-notice__actions', 'cc-tag--outline', '2 waiting']) {
    expect(html).toContain(cls)
  }
})

test('T16.09 the sample props from index.d.ts render through Composer, SessionHeader and SessionLog', () => {
  const composer = {
    value: 'hi', onChange: () => {}, onSend: () => {}, onStop: () => {}, onKeyDown: () => {}, working: true, waiting: true, readOnly: false,
    disabledReason: 'Why', disabledAction: 'Act', mode: 'plan', onModeChange: () => {}, models: [{ value: 'm', label: 'M', desc: 'd' }], model: 'm', onModelChange: () => {},
    queued: [{ id: 'q', text: 'later', busy: false }], paused: [{ id: 'p', text: 'held', sendError: 'it failed', busy: false }, { id: 'e', text: 'edit me' }], onSendPaused: () => {}, onRemovePaused: () => {}, onRemoveQueued: () => {},
    onEdit: () => {}, onResume: () => {}, onRemoveAllPaused: () => {}, pausedBusy: 'resume', pausedDisabled: { all: false, send: false }, editing: { id: 'e', text: 'edit me', busy: false },
    onEditChange: () => {}, onEditSave: () => {}, onEditCancel: () => {}, note: 'Claude already has this message.', lockedMode: { label: 'Read-only', description: 'd' }, placeholder: 'p', hint: 'h', sendLabel: 'Go', inputId: 'in', inputLabel: 'Label', className: 'x',
  } satisfies DS.ComposerProps
  const header = {
    title: 'T', crumbs: [{ label: 'P', href: '/p', color: 'teal' }, { label: 'Here' }], state: 'working', pulse: true, activity: 'Editing', folder: 'f', fullFolder: 'C:/f', view: 'terminal',
    onViewChange: () => {}, viewDisabled: true, menu: [{ label: 'Close' }], editing: false, draft: 'd', onDraftChange: () => {}, onCommit: () => {}, onRename: () => {}, readOnly: false, id: 'h', className: 'x',
  } satisfies DS.SessionHeaderProps
  const log = {
    children: 'text', working: { activity: 'Editing', elapsed: '2 min', pulse: true }, waiting: 'Waiting for you', jump: true, jumpLabel: 'Jump', onJump: () => {}, status: 'Done', label: 'Messages', className: 'x',
  } satisfies DS.SessionLogProps
  const html = renderToStaticMarkup(createElement('div', null, createElement(Composer, composer), createElement(SessionHeader, header), createElement(SessionLog, log)))
  for (const cls of ['cc-composer--disabled', 'cc-composer__qitem', 'cc-composer__qitem--paused', 'cc-composer__qitem--editing', 'cc-composer__pline', 'cc-composer__pbtns', 'cc-composer__hold', 'cc-composer__note', 'cc-composer__editbox', 'cc-composer__err', 'cc-composer__why', 'cc-pill', 'cc-shead__titlerow', 'cc-shead__folder', 'cc-shead__act', 'cc-head__crumbs', 'cc-slog__scroll', 'cc-slog__work--waiting', 'cc-slog__jump', 'cc-slog__time']) {
    expect(html).toContain(cls)
  }
})
