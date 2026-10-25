import type * as React from 'react';

export type Status = 'pending' | 'progress' | 'waiting' | 'review' | 'done';
export type ProjectColor = 'cobalt' | 'violet' | 'green' | 'amber' | 'rose' | 'teal';
export type IconName = 'home' | 'notes' | 'plus' | 'pen' | 'play' | 'spark' | 'close' | 'calendar' | 'refresh' | 'folder' | 'search' | 'external' | 'check' | 'trash' | 'menu' | 'video' | 'terminal' | 'chat' | 'dots' | 'book' | 'copy' | 'list' | 'send' | 'grip' | 'chevron' | 'chevronDown' | 'clock' | 'archive' | 'undo' | 'settings' | 'stop' | 'alert';
export interface ProjectRef { name: string; color?: ProjectColor | string }
export type Priority = 'none' | 'low' | 'medium' | 'high';

/* Atoms */
export interface IconProps { name: IconName; size?: number; strokeWidth?: number; label?: string; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; icon?: IconName; iconAfter?: IconName; href?: string; target?: string; rel?: string; /** Spinner replaces the icon, aria-busy, clicks ignored. */ loading?: boolean }
export declare function Button(props: ButtonProps): React.ReactElement;
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { icon: IconName; label: string; variant?: 'secondary' | 'ghost'; size?: 'sm' | 'md'; loading?: boolean }
export declare function IconButton(props: IconButtonProps): React.ReactElement;
export interface StatusBadgeProps { status: Status; children?: React.ReactNode; className?: string }
export declare function StatusBadge(props: StatusBadgeProps): React.ReactElement;
export interface TagProps { tone?: 'neutral' | 'claude' | 'outline' | 'accent'; mono?: boolean; icon?: IconName; title?: string; children?: React.ReactNode; className?: string }
export declare function Tag(props: TagProps): React.ReactElement;
export interface ColorDotProps { color?: ProjectColor | string; size?: number; faded?: boolean; className?: string }
export declare function ColorDot(props: ColorDotProps): React.ReactElement;
export interface LiveDotProps { tone?: 'progress' | 'waiting'; /** Pulse 3 times (4.8 s). Only for a state change seen while the page is open (Q-048, Q-051). */ pulse?: boolean; className?: string }
export declare function LiveDot(props: LiveDotProps): React.ReactElement;
export interface KbdProps { children?: React.ReactNode; className?: string }
export declare function Kbd(props: KbdProps): React.ReactElement;
export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> { invalid?: boolean }
export declare function TextInput(props: TextInputProps): React.ReactElement;
export interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> { invalid?: boolean }
export declare function TextArea(props: TextAreaProps): React.ReactElement;
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { options: Array<string | { value: string; label: string }>; invalid?: boolean; /** Read-only look for archived views: readable, no arrow, changes blocked, still focusable. */ readOnly?: boolean }
export declare function Select(props: SelectProps): React.ReactElement;
export interface SwatchProps { color: ProjectColor | string; selected?: boolean; label?: string; onClick?: () => void; onKeyDown?: React.KeyboardEventHandler; tabIndex?: number; disabled?: boolean; className?: string }
export declare function Swatch(props: SwatchProps): React.ReactElement;
export interface DateInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> { /** YYYY-MM-DD */ value?: string; onClear?: () => void; clearLabel?: string; invalid?: boolean }
export declare function DateInput(props: DateInputProps): React.ReactElement;
export interface SkeletonProps { lines?: number; width?: number | string; height?: number | string; className?: string }
export declare function Skeleton(props: SkeletonProps): React.ReactElement;

/* Molecules */
export interface FieldProps { label: string; htmlFor: string; hint?: string; /** Error text; also sets aria-invalid and aria-describedby on the child. */ error?: string; children: React.ReactNode; className?: string }
export declare function Field(props: FieldProps): React.ReactElement;
export interface SegmentedProps { options: Array<{ value: string; label: string }>; value?: string; defaultValue?: string; onChange?: (value: string) => void; label?: string; disabled?: boolean; className?: string }
export declare function Segmented(props: SegmentedProps): React.ReactElement;
export interface SwatchGroupProps { value?: ProjectColor; defaultValue?: ProjectColor; onChange?: (color: ProjectColor) => void; label?: string; colors?: ProjectColor[]; disabled?: boolean; id?: string; className?: string }
export declare function SwatchGroup(props: SwatchGroupProps): React.ReactElement;
export interface ComboboxOption { value: string; label: string; color?: ProjectColor | string }
export interface ComboboxProps { options: Array<string | ComboboxOption>; value?: string; defaultValue?: string; onChange?: (value: string) => void; placeholder?: string; emptyText?: string; id?: string; disabled?: boolean; defaultOpen?: boolean; openOnFocus?: boolean; invalid?: boolean; 'aria-invalid'?: boolean | 'true' | 'false'; 'aria-describedby'?: string; className?: string }
export declare function Combobox(props: ComboboxProps): React.ReactElement;
export type MenuItem = { label: string; icon?: IconName; hint?: string; onSelect?: () => void; danger?: boolean; disabled?: boolean } | { separator: true } | { heading: string };
export interface MenuProps { label: string; icon?: IconName; children?: React.ReactNode; items: MenuItem[]; align?: 'start' | 'end'; variant?: 'secondary' | 'ghost'; size?: 'sm' | 'md'; defaultOpen?: boolean; triggerTitle?: string; triggerRole?: string; triggerClassName?: string; onTriggerKeyDown?: React.KeyboardEventHandler; id?: string; className?: string }
export declare function Menu(props: MenuProps): React.ReactElement;
export interface TabsProps { tabs: Array<{ id: string; label: string; count?: number; countLabel?: string; href?: string }>; active?: string; onChange?: (id: string) => void; label?: string; className?: string }
export declare function Tabs(props: TabsProps): React.ReactElement;
export interface NavItemProps { label: string; icon?: IconName; color?: ProjectColor | string; meta?: number | string; metaLabel?: string; metaTone?: 'danger'; active?: boolean; href?: string; onClick?: () => void; expanded?: boolean; controls?: string; muted?: boolean; faded?: boolean; title?: string; className?: string }
export declare function NavItem(props: NavItemProps): React.ReactElement;
export interface StatTileProps { status: Status; count: number; pulse?: boolean; label?: string; srLabel?: string; loading?: boolean; className?: string }
export declare function StatTile(props: StatTileProps): React.ReactElement;
export interface StatusBarProps { counts: Partial<Record<Status, number>>; size?: 'md' | 'lg'; label?: string; className?: string }
export declare function StatusBar(props: StatusBarProps): React.ReactElement;
export interface TaskCardProps {
  id?: string; title: string; status?: Status; claude?: boolean;
  live?: string; liveTone?: 'progress' | 'waiting' | 'idle' | 'error'; livePulse?: boolean;
  question?: string; project?: ProjectRef;
  due?: string; dueState?: 'late' | 'today'; dueLate?: string; priority?: Priority;
  action?: 'start' | 'open' | 'respond' | 'retry'; actionLoading?: boolean;
  onOpen?: () => void; onAction?: () => void; onGripKeyDown?: React.KeyboardEventHandler;
  /** Q-049 (decided D): clicking the grip, or Enter on it, opens these move actions; Space still starts a keyboard drag. Board builds them when given onMove. */ moveMenu?: MenuItem[]; moveMenuOpen?: boolean;
  readOnly?: boolean; dragging?: boolean; loading?: boolean; className?: string
}
export declare function TaskCard(props: TaskCardProps): React.ReactElement;
export interface MeetingRowProps { time: string; end?: string; title: string; meta?: string; joinUrl?: string; next?: boolean; startsIn?: string; now?: boolean; className?: string }
export declare function MeetingRow(props: MeetingRowProps): React.ReactElement;
export interface DueRowProps { day?: string; month?: string; title: string; project?: ProjectRef; status: Status; relative?: string; late?: boolean; fullDate?: string; label?: string; onClick?: () => void; className?: string }
export declare function DueRow(props: DueRowProps): React.ReactElement;
export interface ChatMessageProps { from?: 'you' | 'assistant' | 'claude' | 'tool'; time?: string; children?: React.ReactNode; filed?: { client: string; text: string }; undo?: boolean; undone?: boolean; onUndo?: () => void; failed?: boolean; onRetry?: () => void; final?: boolean; /** Force the bubble to be a focusable scroll region; set automatically when the content holds a <pre>. */ scrollable?: boolean; className?: string }
export declare function ChatMessage(props: ChatMessageProps): React.ReactElement;
export interface ToastProps { tone?: 'success' | 'info' | 'warning'; children?: React.ReactNode; action?: string; onAction?: () => void; /** Shown as a Kbd beside the action, e.g. 'Ctrl Z' for Undo (Q-047). */ shortcut?: string; /** null hides the Close button. */ onClose?: (() => void) | null; icon?: IconName; className?: string }
export declare function Toast(props: ToastProps): React.ReactElement;
export interface EmptyStateProps { title: string; children?: React.ReactNode; icon?: IconName; action?: string; actionIcon?: IconName; actionVariant?: 'primary' | 'secondary'; onAction?: () => void; headingLevel?: 2 | 3 | 4; compact?: boolean; className?: string }
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;
export interface CommandTriggerProps { placeholder?: string; shortcut?: string; onClick?: () => void; disabled?: boolean; disabledReason?: string; className?: string }
export declare function CommandTrigger(props: CommandTriggerProps): React.ReactElement;

/* Organisms */
export interface SidebarProject { id: string; name: string; color?: ProjectColor | string; count?: number; href?: string }
export interface SidebarProps { active?: string; title?: string; nav?: Array<{ id: string; label: string; icon: IconName; meta?: number | string; metaTone?: 'danger'; metaLabel?: string; href?: string }>; projects?: SidebarProject[]; archived?: SidebarProject[]; archivedOpen?: boolean; notebooks?: Array<{ id: string; label: string; meta?: string; href?: string }>; status?: Array<{ label: string; ok?: boolean; href?: string }>; settings?: boolean; settingsHref?: string; dueMeta?: number | string; generalCount?: number; onNewProject?: () => void; className?: string }
export declare function Sidebar(props: SidebarProps): React.ReactElement;
export interface PageHeaderProps { title: React.ReactNode; color?: ProjectColor | string; faded?: boolean; crumbs?: Array<{ label: string; href?: string }>; eyebrow?: React.ReactNode; meta?: React.ReactNode; actions?: React.ReactNode; size?: 'md' | 'xl'; className?: string }
export declare function PageHeader(props: PageHeaderProps): React.ReactElement;
export interface BoardColumnProps { status: Status; count?: number; children?: React.ReactNode; addable?: boolean; onAdd?: () => void; addLabel?: string; empty?: React.ReactNode; olderCount?: number; olderOpen?: boolean; onShowOlder?: () => void; dropTarget?: boolean; loading?: boolean; readOnly?: boolean; className?: string }
export declare function BoardColumn(props: BoardColumnProps): React.ReactElement;
export interface BoardProps { columns: Array<{ status: Status; tasks: TaskCardProps[]; olderCount?: number; olderOpen?: boolean; onShowOlder?: () => void; dropTarget?: boolean }>; onOpenTask?: (task: TaskCardProps) => void; onTaskAction?: (task: TaskCardProps) => void; /** Move menu target: lane status and index (0 = top). */ onMove?: (task: TaskCardProps, status: Status, index: number) => void; onAdd?: () => void; addLabel?: string; empty?: React.ReactNode; loading?: boolean; readOnly?: boolean; className?: string }
export declare function Board(props: BoardProps): React.ReactElement;
export interface ProjectCardProps { name: string; color?: ProjectColor | string; path?: string; fullPath?: string; counts?: Partial<Record<Status, number>>; hadTasks?: boolean; summary?: string; href?: string; loading?: boolean; className?: string }
export declare function ProjectCard(props: ProjectCardProps): React.ReactElement;
export interface AgendaPanelProps { meetings: MeetingRowProps[]; title?: string; source?: string; state?: 'ok' | 'stale' | 'unavailable' | 'disconnected'; refreshing?: boolean; onRefresh?: () => void; loading?: boolean; className?: string }
export declare function AgendaPanel(props: AgendaPanelProps): React.ReactElement;
export interface AttentionItem { id?: string; title: string; project?: ProjectRef; question?: string; asked?: string; long?: boolean; expanded?: boolean; onToggle?: () => void; onOpen?: () => void; onRespond?: () => void }
export interface AttentionPanelProps { items: AttentionItem[]; pulse?: boolean; limit?: number; showAll?: boolean; onShowAll?: () => void; loading?: boolean; className?: string }
export declare function AttentionPanel(props: AttentionPanelProps): React.ReactElement;
export interface ClaudeWorkingItem { id?: string; title: string; project?: string; color?: ProjectColor | string; running?: string; activity?: string; href?: string; onOpen?: () => void }
export interface ClaudeWorkingPanelProps { items: ClaudeWorkingItem[]; pulse?: boolean; title?: string; limit?: number; showAll?: boolean; onShowAll?: () => void; loading?: boolean; className?: string }
export declare function ClaudeWorkingPanel(props: ClaudeWorkingPanelProps): React.ReactElement;
export interface ChatPanelProps { title?: string; description?: string; messages: Array<{ from: 'you' | 'assistant' | 'claude' | 'tool'; time?: string; text: React.ReactNode; filed?: { client: string; text: string }; undone?: boolean; onUndo?: () => void; failed?: boolean; onRetry?: () => void; final?: boolean }>; placeholder?: string; hint?: string; sendLabel?: string; inputId?: string; inputLabel?: string; value?: string; onChange?: React.ChangeEventHandler<HTMLTextAreaElement>; onSend?: () => void; busy?: boolean; busyText?: string; emptyText?: string; readOnly?: boolean; className?: string }
export declare function ChatPanel(props: ChatPanelProps): React.ReactElement;
export interface ClientNotesProps { client: string; notes: Array<{ text: string; date?: string; onEdit?: () => void }>; editingIndex?: number; editor?: React.ReactNode; emptyText?: string; readOnly?: boolean; className?: string }
export declare function ClientNotes(props: ClientNotesProps): React.ReactElement;
export interface DialogProps { title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; open?: boolean; inline?: boolean; size?: 'confirm' | 'form' | 'command'; width?: number; role?: 'dialog' | 'alertdialog'; bare?: boolean; error?: React.ReactNode; onClose?: () => void; id?: string; className?: string }
export declare function Dialog(props: DialogProps): React.ReactElement | null;
export interface DrawerProps { title: string; titleAction?: React.ReactNode; eyebrow?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; open?: boolean; inline?: boolean; loading?: boolean; onClose?: () => void; id?: string; className?: string }
export declare function Drawer(props: DrawerProps): React.ReactElement | null;
export interface BannerProps { title?: string; children?: React.ReactNode; tone?: 'neutral' | 'warning' | 'accent'; icon?: IconName; action?: React.ReactNode; urgent?: boolean; onClose?: () => void; closeLabel?: string; className?: string }
export declare function Banner(props: BannerProps): React.ReactElement;

/* Template */
export interface AppShellProps { sidebar?: React.ReactNode; children?: React.ReactNode; banner?: React.ReactNode; theme?: 'light' | 'dark'; title?: string; menuOpen?: boolean; onMenuToggle?: (open: boolean) => void; className?: string }
export declare function AppShell(props: AppShellProps): React.ReactElement;

declare global {
  interface Window {
    CC: {
      Icon: typeof Icon; Button: typeof Button; IconButton: typeof IconButton; StatusBadge: typeof StatusBadge; Tag: typeof Tag; ColorDot: typeof ColorDot; LiveDot: typeof LiveDot; Kbd: typeof Kbd;
      TextInput: typeof TextInput; TextArea: typeof TextArea; Select: typeof Select; Swatch: typeof Swatch; DateInput: typeof DateInput; Skeleton: typeof Skeleton;
      Field: typeof Field; Segmented: typeof Segmented; SwatchGroup: typeof SwatchGroup; Combobox: typeof Combobox; Menu: typeof Menu; Tabs: typeof Tabs; NavItem: typeof NavItem; StatTile: typeof StatTile; StatusBar: typeof StatusBar; TaskCard: typeof TaskCard;
      MeetingRow: typeof MeetingRow; DueRow: typeof DueRow; ChatMessage: typeof ChatMessage; Toast: typeof Toast; EmptyState: typeof EmptyState; CommandTrigger: typeof CommandTrigger;
      Sidebar: typeof Sidebar; PageHeader: typeof PageHeader; BoardColumn: typeof BoardColumn; Board: typeof Board; ProjectCard: typeof ProjectCard; AgendaPanel: typeof AgendaPanel;
      AttentionPanel: typeof AttentionPanel; ClaudeWorkingPanel: typeof ClaudeWorkingPanel; ChatPanel: typeof ChatPanel; ClientNotes: typeof ClientNotes; Dialog: typeof Dialog; Drawer: typeof Drawer; Banner: typeof Banner;
      AppShell: typeof AppShell;
      icons: IconName[]; statuses: Status[]; projectColors: ProjectColor[];
    };
  }
}
