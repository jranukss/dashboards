> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Components

There are 44 components in namespace `CC`. Full props are in `design/system/project/components/index.d.ts`, guidelines in `components/<Name>/README.md`, and live previews on the design-system page. "Name" means the accessible name.

Every component has a light and a dark theme from tokens, and a visible focus ring. Most of them also stop animating under reduced motion; the exceptions are noted in design-spec.md.

## Atoms
| Component | Key props | States | Accessibility contract |
| --- | --- | --- | --- |
| Icon | name, size, strokeWidth, label | default | `aria-hidden`, unless it has `label`: then `role="img"` and the name is the label. |
| Button | variant primary·secondary·ghost·danger, size sm·md·lg, icon, iconAfter, href, target, loading, disabled | default, hover, focus, active, disabled (reason shown beside it), loading (spinner, `aria-busy`, clicks ignored); danger is filled inside a dialog footer | Native `<button>` or `<a>`. Name = visible label (an `aria-label` must start with it). md and lg are 44px; sm is 32px, 44px on touch. |
| IconButton | icon, label (required), variant, size, loading | default, hover, focus, disabled, loading (icon spins) | Name and tooltip come from `label`. 44px (sm 32 only inside rows). |
| StatusBadge | status, children | 5 statuses | The word is always visible text; the dot is hidden. |
| Tag | tone neutral·claude·outline·accent, mono, icon, title | 4 tones, overflow ellipsis | Not interactive. When it must act, wrap it in a link named for the destination ("Create CLAUDE.md"). |
| ColorDot | color, size, faded | 6 colours, faded | `aria-hidden`; the project name beside it carries the meaning. |
| LiveDot | tone progress·waiting, pulse | steady with ring (default), pulse (3 × 1.6 s, then steady), reduced motion (never pulses) | `aria-hidden`. Pass `pulse` only for a state change seen while the page is open (Q-048, Q-051). |
| Kbd | children | default | `<kbd>` |
| TextInput | input attrs, invalid | default, hover, focus, disabled, read-only, invalid | Labelled by Field; hint and error through `aria-describedby`; `aria-invalid`. |
| TextArea | textarea attrs, invalid | as TextInput, plus overflow scroll | As TextInput. In composers Enter sends and Shift+Enter adds a line (the app handles the keys). |
| Select | options, invalid, select attrs | default, focus, disabled, read-only, invalid | Native select. Over 12 options use Combobox. |
| Swatch | color, selected, onClick, tabIndex, disabled | default, focus, selected (ring and check), disabled | `role="radio"`, named by its colour ("Teal"), `aria-checked`. |
| DateInput | value (YYYY-MM-DD), onChange, onClear, disabled, invalid | empty (Clear disabled), set, disabled, invalid | Native `type="date"`, labelled by Field. Clear is named "Clear due date". |
| Skeleton | lines, width, height | shimmer (3 cycles), static | `aria-hidden`; the containing region sets `aria-busy`. |

## Molecules
| Component | Key props | States | Accessibility contract |
| --- | --- | --- | --- |
| Field | label, htmlFor, hint, error, children | default, with hint, invalid, disabled | `<label for>`. Hint `#id-hint` and error `#id-error` are wired onto the child; the error is `role="alert"` (announced when it appears). |
| Segmented | options, value, onChange, label, disabled | default, selected (raised plus check), disabled; full width under 400px | `role="radiogroup"` named by label, roving tabindex, arrow keys move and select, 44px options. |
| SwatchGroup | value, onChange, label, disabled | as Swatch | A radio group labelled "Color", one Tab stop, arrow keys. |
| Combobox | options {value,label,color}, value, onChange, placeholder, emptyText | closed, open, filtered, no match ("No project matches"), disabled | ARIA 1.2 combobox: `aria-expanded`, `aria-controls`, `aria-activedescendant`, listbox options with `aria-selected`. Escape closes. Focus stays in the input; the `ul role=listbox` is `tabIndex={-1}` so a scrolling list is never a Tab stop (TR-010). |
| Menu | label, icon or children, items {label, icon, hint, onSelect, danger, disabled} or {separator} or {heading}, align | closed, open, hover/focus item, danger, disabled | Menu button: `aria-haspopup="menu"`, `aria-expanded`, items `role="menuitem"`. Arrow keys move; Escape closes and returns focus. 44px items. |
| Tabs | tabs {id,label,count,countLabel,href}, active | default, active (underline) | With hrefs: a `nav` of links with `aria-current="page"`. The visible count stays in the name ("Board 5 open tasks"; TR-005). |
| NavItem | label, icon or color, meta, metaLabel, metaTone danger, active, href or onClick, expanded, controls, muted, faded | default, hover, active, muted, faded, overdue count (red plus icon), overflow | `aria-current` when active; disclosures are buttons with `aria-expanded`. The visible count stays in the name, then hidden text gives its meaning ("Playground 5 open tasks", "Due dates 2 due today or overdue"; TR-005). 44px. |
| StatTile | status, count, label, srLabel, pulse, loading | default, zero, waiting (live dot), loading | Read as "‹srLabel or label›, N"; the leading zero is not read. |
| StatusBar | counts, size, label | default, empty ("No tasks") | `role="img"` with a text label. |
| TaskCard | title, status, claude, live, liveTone progress·waiting·idle·error, livePulse, question, due, dueState late, dueLate, priority none·low·medium·high, action start·open·respond·retry, actionLoading, onOpen, onAction, onGripKeyDown, moveMenu, readOnly, dragging, loading | default, hover, focus (ring around the card), dragging, working, waiting, launch pending (idle), Try again, start failed (error), overdue, read-only, loading, overflow | `article`. The title is a button whose hit area covers the card, named "‹title›, ‹status›, due ‹date›[, late], ‹priority›". Grip button "Move ‹title›": click or Enter opens the Move menu, Space starts a keyboard drag (Q-049 D). Action button named "‹label›: ‹title›". Live text is not announced on each poll. |
| MeetingRow | time, end, title, meta, joinUrl, next, startsIn, now | row, callout, now, no link, overflow | Join is named "Join ‹title›" and opens a new tab. The focus ring inside the callout uses `on-claude`. |
| DueRow | day, month, title, project, status, relative, late, fullDate, onClick | default, hover, focus, late (red plus icon), no date | One button. Its name is built from the visible content in visible order (WCAG 2.5.3 Label in Name, TR-005): "24 Oct · Sat 1:1 with Kevin Dashboards Pending in 7 d", then hidden text ", due Sat, Oct 24" (`fullDate`). No `aria-label`; the late word is visible ("2 d late"). |
| ChatMessage | from you·assistant·claude·tool, time, filed, undone, onUndo, failed, onRetry, final | you, assistant, claude, tool step, final, receipt, undone, not sent | Sender as text plus a hidden "said:". Undo is named "Undo: ‹note›"; Try again sits on failed messages. |
| Toast | tone success·info·warning, action, onAction, onClose (null hides it), icon | success, info, warning (primary action), with action | Warning is `role="alert"`, the others `role="status"`. Rendered in one persistent `.cc-toast-region` (left of the drawer when it is open). Never takes focus. One at a time. `shortcut="Ctrl Z"` shows the Undo key. Region rules: see screens/dialogs-and-toasts.md (Q-046, Q-047, Q-050). |
| EmptyState | title, children, icon, action, onAction, headingLevel, compact | with action, without (read-only), compact | Heading at headingLevel; the action is a real Button. |
| CommandTrigger | placeholder, shortcut, onClick, disabled, disabledReason | default, hover, disabled with reason | No `aria-label`: the name is the visible placeholder followed by the key (WCAG 2.5.3, TR-005), e.g. "Tell Claude what to do: “add a task to Dashboards…” Ctrl K". `aria-keyshortcuts="Control+K"`; the reason is linked through `aria-describedby`. |

## Organisms
| Component | Key props | States | Accessibility contract |
| --- | --- | --- | --- |
| Sidebar | active, nav, projects, archived, archivedOpen, notebooks, status {label, ok, href}, settingsHref, onNewProject | active row, archived open or closed, Due count hidden at 0 or red with icon, CLI off, many projects (scrolls) | `nav "Main"`, group headings, counts read with their meaning, Archived disclosure with `aria-expanded`, Settings at the bottom, status lines as links. |
| PageHeader | title, color, faded, crumbs, eyebrow, meta, actions, size | default, long title, long path (ellipsis plus tooltip), narrow (actions wrap) | One `h1`. Breadcrumb is a `nav` with an `ol`; the last crumb has `aria-current="page"`. DOM order: crumb, eyebrow, title, `actions`, `meta` (TR-013); the layout is a CSS grid (actions right, below the meta under 640px), so Tab order is crumb, actions, meta links. |
| BoardColumn | status, count, children, addable, onAdd, addLabel, empty, olderCount, olderOpen, onShowOlder, dropTarget, loading, readOnly | default, drop target, empty (EmptyState replaces the Add row), read-only ("Nothing here"), Show older (N), loading (no count shown, TR-012) | `section` named "‹status›, N tasks", or "‹status›, loading" while loading. Add task named "Add task to ‹project›". "Show older" has `aria-expanded`. |
| Board | columns, onOpenTask, onTaskAction, onMove, onAdd, addLabel, empty, loading, readOnly | default, dragging, empty, read-only, loading, sideways overflow | Lanes as above. Drag announcements come from the drag layer. A move, by drag or by the grip's Move menu (`onMove`), is reported as (task, targetStatus, targetIndex). |
| ProjectCard | name, color, path, fullPath, counts, hadTasks, summary, href, loading | default, hover, "No tasks yet", "All done", loading | A link whose accessible name is its visible text in reading order: "‹name› ‹folder› ‹summary›" (no `aria-label`; WCAG 2.5.3, same rule as TR-005). The status bar is `aria-hidden`: its counts are not read. |
| AgendaPanel | meetings, source, state ok·stale·unavailable·disconnected, refreshing, onRefresh, loading | as listed, plus empty | `section` labelled by its heading. Refresh is named "Refresh calendar" with `aria-busy` while refreshing. The source line is polite. |
| AttentionPanel | items {title, project, question, asked, long, expanded, onToggle, onOpen, onRespond}, limit, showAll, onShowAll, loading | empty, items, Show all, Show N more, loading | `section`; a list; while `loading` the right side of the heading is empty (skeleton only, TR-009); each title is a heading with a button; Respond is named "Respond to ‹title›". New items are not announced here. Tab order per item: title, Show all / Show less (long questions only; `aria-expanded`), Respond; then Show N more after the list (F-108). |
| ClaudeWorkingPanel | items {title, project, color, running, activity, href or onOpen}, limit, showAll, loading | empty, rows, Show N more, loading | `section`; a list of links named "‹title›, ‹project› · running N min". Changes are not announced. |
| ChatPanel | title, description, messages, value, onChange, onSend, busy, busyText, hint, sendLabel, inputId, emptyText, readOnly | empty, sending or replying (composer disabled plus "… is writing"), not sent, long log, read-only | Log is `role="log"` (polite) and keyboard-focusable (`tabIndex={0}`) so a long log scrolls with the arrow keys. Composer labelled "Message" with the hint linked. Keys (Q-029): Enter sends, Shift+Enter adds a line, Enter during IME composition is ignored (neither sends nor adds a line). Focus stays in the composer after sending. |
| ClientNotes | client, notes {text, date, onEdit}, editingIndex, editor, readOnly | empty, notes, editing, read-only | Named by the client. Notes are a list. Edit is named "Edit note: ‹first words›…" and is visible on focus. |
| Dialog | title, description, size confirm·form·command, role dialog·alertdialog, bare, error, footer, onClose | open, submitting, invalid, server refused (error), narrow (bottom sheet) | `aria-modal`, labelled and described. Focus trap; initial focus per design-spec. Modality is Tab trap + `aria-modal` + scrim, not `inert` (same as Drawer, same Menu risk). Escape and Close cancel. A scrim click closes only when nothing has been typed. |
| Drawer | title, titleAction, eyebrow, footer, loading, onClose | open, loading, read-only, live, overflow (body scrolls; header and footer fixed), narrow (full width) | A `div` with `role="dialog"` `aria-modal="true"` (never `aside`: axe forbids `role="dialog"` on it), labelled by the title `h2` (tabindex -1, the default focus target). Focus trap; returns focus to the opener. Modality is Tab trap + `aria-modal` + scrim, not `inert`: Menu lists render into `main` and toasts must stay clickable. Risk: a Menu opened inside it portals outside the `aria-modal` subtree (check in T06.04 AC 8). |
| Banner | title, children, tone neutral·warning·accent, icon, action, urgent, onClose | neutral, warning, closable (one-time notices only), narrow | Status, or `alert` when something broke. Icon hidden. |

## Template
| Component | Key props | States | Accessibility contract |
| --- | --- | --- | --- |
| AppShell | sidebar, children, banner, theme, title, menuOpen, onMenuToggle | wide, narrow (top bar plus overlay sidebar), menu open | Skip link first. The narrow top bar is a `<header>`. `nav` and `main#cc-main`. The menu button has `aria-expanded` and `aria-controls`. Gallery: shown in iframes of `/__ds?shell=wide\|narrow\|open` (dev only). |

## Page-level classes (bundle.css)
- `.cc-home` and `.cc-home__side`: the Home grid, where the DOM order is the narrow reading order (see design-spec).
- `.cc-toast-region` and `.cc-toast-region--drawer`: the one live toast container.
- `.cc-link`: a text-style button ("Show all", "Show N more").

## Notes added by TR-006 (2026-10-25, design system `1792968625-1a4f`)
- **Tag:** never wider than its container; long text ends in an ellipsis, full text in `title`.
- **Button:** press movement and transitions stop under reduced motion.
- **Swatch:** the selected ring keys on `aria-checked`.
- **Select:** disabled shows an `line-control` arrow. New `readOnly` look for archived views: `surface-2`, `ink-2` text, no arrow, `aria-readonly`, focusable, changes blocked. Use `disabled` only when an action is blocked for a stated reason.
- **DateInput:** after Clear, focus moves to the date field.
- **Segmented:** disabled state (muted text, flat selected fill with its check).
- **Field:** passes `aria-invalid` and `aria-describedby` to Combobox too.
- **Menu:** width max-content, 220 to 360px (or window minus 32px); labels one line with an ellipsis, about 36 characters at most. Placement: below and start-aligned; above if there's no room; end-aligned if it would pass the right edge; scrolls past the window height. Never put `overflow: hidden` on a container of a Menu.
- **DueRow:** the date block never wraps (min 56px, grows).
- **MeetingRow:** a plain row's title wraps to 2 lines then an ellipsis.
- **TaskCard:** title and question clamp to 3 lines. The card has no `overflow: hidden`; the status rail is rounded.
- **ChatMessage:** a bubble containing a `<pre>` is a focusable, named scroll region (`scrollable` forces it). Its name is "Your message with code; use arrow keys to scroll" for `you` and "‹sender›'s message with code; use arrow keys to scroll" otherwise (TR-008). The tab stop stays.
