Command Center is a calm instrument panel for one person's work: projects (each one a folder), tasks that Claude can run, today's meetings, and weekly client notes. The interface stays quiet so that the few things that need you (a question from Claude, a meeting about to start, something overdue) are the only things that light up.

## Principles

- **Quiet by default, loud on purpose.** Neutrals carry the page. `accent` marks the one main action and work in progress. `status-waiting` is the only colour that asks for attention; its `LiveDot` pulses three times when a question arrives, then stays steady while Claude waits.
- **Status is always a word plus a colour.** Pending, In progress, Waiting for you, In review, Done: the order is fixed and every status shows its word (`StatusBadge`), never a colour alone.
- **One next action per thing.** A task card shows exactly one button: Start in Claude, Open conversation or Respond.
- **Projects are folders.** Show the folder path in mono. Never show branches, remotes or pull requests on project surfaces.
- **Real content only.** Empty areas get an `EmptyState` that says what will appear there, never sample data.

## Structure: atomic design

Components are layered. Each layer only composes the layers below it, so a change to an atom reaches every screen.

| Level | What it is | Components |
| --- | --- | --- |
| Tokens | Raw values: colour, type, spacing, radius, shadow, size | `tokens.json` |
| Atoms | One element, no layout opinion | Icon, Button, IconButton, StatusBadge, SessionBadge, Tag, ColorDot, LiveDot, Kbd, TextInput, TextArea, Select, Choice, Swatch, DateInput, Skeleton, Prose |
| Molecules | A few atoms doing one job | Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem, StatTile, StatusBar, TaskCard, MeetingRow, DueRow, ChatMessage, CodeBlock, ActivityGroup, SessionNote, SessionRow, Toast, EmptyState, CommandTrigger |
| Organisms | A self-contained region of a screen | Sidebar, PageHeader, BoardColumn, Board, ProjectCard, AgendaPanel, AttentionPanel, ClaudeWorkingPanel, ChatPanel, ClientNotes, Dialog, Drawer, Banner, PermissionCard, QuestionCard, Composer, SessionHeader, SessionLog, TerminalPane, StartupNotice |
| Templates | The page frame | AppShell |
| Pages | A template filled with real data | Home, Project board, Project context, Archived project, General tasks, Weekly sync notes, Due dates, Settings, Task drawer, dialogs, Session (chat), Session (terminal), Sessions, New session, Background helper (Settings row, confirms, update banner, startup notices) |

Rules for growing it:

- Add a new atom only when no existing atom can take a new `variant` or `tone`.
- A molecule or organism takes data as props (`title`, `counts`, `items`) and never fetches.
- Pages are compositions. If a page needs custom markup more than once, it is a missing organism: add it here first.
- Name components by what people see ("TaskCard", "AgendaPanel"), not by how they are built.

## Content and voice

- Write from Juan's side of the screen, in plain sentences: "Waiting for you", "Nothing needs you right now", "Archived Playground".
- Sentence case everywhere: buttons, headings, tabs, dates ("Start in Claude", "Rest of today", "Fri, Oct 16"). `overline` labels are the one uppercase style.
- Buttons say exactly what happens: "Archive project", "Unarchive project", "Start in Claude". The toast repeats it in the past tense: "Archived Playground", with Undo.
- Name Claude as Claude. The assistant in notebooks is "Assistant".
- Times are 24-hour (`14:30`), dates short (`Oct 24`, `Wed, Oct 14`), counts in mono.
- Claude sessions in the app (v2): the thing is a "session" everywhere (never "conversation" or "chat" as a noun; "Chat" and "Terminal" are the two views of one session). A session's state words are Working, Waiting for you, Finished, Stopped, Couldn't finish. "Allow once", "Always allow", "Deny"; "Send answer"; "Queue message"; "Stop" interrupts the turn and "Stop Claude" is its menu item; "Close session" ends the process and keeps the history. Reasons that disable a control are written out next to it.
- One term per thing: "Respond" (never Reply), "Archive project" / "Unarchive project", "Waiting for you", "Assistant" for the notebook, "Open a copy in Claude" for a session the desktop app never saw.
- Errors say what went wrong and how to fix it: "This project's folder isn't on this machine any more. Change folder".
- No emoji, no exclamation marks, no filler.

## Colour

- Ground every page in `bg`. Put content on `surface` cards; use `surface-2` for an inset inside a card and `lane` for board columns. Dialogs, drawers and toasts use `overlay` with `shadow-overlay` over `scrim`.
- Text: `ink` for primary text, `ink-2` for secondary and body text inside cards, `muted` for metadata, counts and placeholders. All three read at 4.5:1 or better on `bg`, `surface`, `surface-2`, `lane` and `overlay` in both themes.
- `accent` is the signal colour: primary buttons, links, the selected nav item (`accent-soft` + `accent-ink`), focus rings (`focus`) and In progress. Text on an accent fill uses `on-accent`.
- Status colours come in threes: `status-<name>` for dots, rails and bar segments; `status-<name>-soft` for badge fills; `status-<name>-ink` for text on the soft fill.
- `danger` is only for destructive actions. `claude` (ink) with `on-claude` is the fill of the Claude tag and the next-meeting callout.
- Terminal: `term-bg`, `term-fg`, `term-cursor`, `term-selection` (+ `term-selection-fg`) and the 16 ANSI colours `term-black` … `term-bright-white` exist in both themes and map one to one onto xterm's theme. Every ANSI colour is 4.5:1 or better on `term-bg` (checked 2026-11-18), so even "black" is readable; set xterm `minimumContrastRatio: 4.5` as well. Nothing outside the terminal uses them.
- Project colours (`project-cobalt`, `-violet`, `-green`, `-amber`, `-rose`, `-teal`) identify projects in `ColorDot`, page header marks and swatches. They are never used for text or status.
- Borders: `line` for hairlines and card edges, `line-control` for the edges of inputs and secondary buttons (3:1 on every surface, lanes included).
- Focus rings use `focus`; inside the dark next-meeting callout they switch to `on-claude`, because `accent` is under 3:1 on `claude`.
- Never use opacity to quiet text (read-only cards use `surface-2` and `ink-2` instead), so every text pair keeps 4.5:1. Check every new pair in both themes before adding it.

## Type

- Three families: `display` (Bricolage Grotesque) for page titles, the greeting and big numbers; `sans` (Geist) for everything you read; `mono` (Geist Mono) for paths, times, counts and keys.
- Styles: `display-xl` for the Home greeting only; `display` for page titles; `title` for dialog and drawer titles; `stat` for StatTile numbers; `heading` for card headings; `body` and `body-strong` for text and task titles; `small` for secondary lines; `caption` for badges and hints; `overline` for sidebar group labels; `mono`, `mono-sm`, `mono-xs` for data.
- Use `font-variant-numeric: tabular-nums` (the `cc-mono` class) wherever digits line up.

## Space, shape and depth

- Spacing steps: `space-1` (4) to `space-14` (56). Cards pad with `space-5`; task cards with `space-3`; pages pad with `space-8` on desktop and 16px on a phone; sections are `space-6` apart.
- Radii: `radius-sm` for badges and tags, `radius-md` for controls and task cards, `radius-lg` for cards and lanes, `radius-xl` for dialogs and drawers, `radius-full` for dots and bars.
- Depth comes from borders first. `shadow-card` on resting cards, `shadow-raised` on hover and drag, `shadow-overlay` on overlays. No other shadows.
- Controls are `control-md` (44px) tall by default; `control-sm` (32px) only inside cards and rows, and they grow to 44px on touch screens (`pointer: coarse`); the command trigger is `control-lg`.
- Session pages (v2): the chat column is `chat-width` (800px) and centred; the log is the only part that scrolls as a whole, with the docked cards and the composer below it in normal layout (never fixed over it). A docked card scrolls only its middle: its heading and footer stay. Floors (TR-044): the log keeps `session-log-min` (6rem), a card keeps `dock-min` (15rem; 20rem under 480px), the header and the composer never shrink; the dock gives way first, and a window too short for all of them scrolls the page up and down, never sideways. The terminal view uses the full width.
- Breakpoint: below 768px the sidebar goes behind a Menu button in a top bar, pages pad 16px, titles step down (display-xl 34px, display 26px), dialogs become bottom sheets and the drawer goes full width. Supported down to 360px; only board lanes scroll sideways.

## Motion and states

- Motion is short and functional: 150ms colour transitions on hover, a 1px press on buttons, the `LiveDot` pulse (three 1.6s pulses, 4.8s in all, only when a state changes while the page is open, then a steady dot with a ring: Q-048, Q-051), the 0.8s button spinner, skeleton shimmer (three cycles). Under reduced motion the pulse, shimmer, drawer slide and dialog scale stop; spinners slow down.
- Every interactive element shows `focus` as a 2px solid outline with a 2px offset.
- Hover: secondary controls fill with `surface-2` and darken their border to `ink-2`; cards lift to `shadow-raised`.
- Archived projects render read-only: cards drop their grip, shadow and actions and sit on `surface-2`, lanes show "Nothing here", and a `Banner` offers Unarchive project.
- Loading shows `Skeleton` blocks in place of numbers and lists, never zeros or sample data.
- Sessions (v2): nothing moves for more than 5 s. The "Claude is working" line is a `LiveDot` (three pulses when work starts while the page is open, then steady) plus text and an elapsed time updated every 10 s; running steps use a steady dot too. Streaming text appears in place with no caret and no typing animation. Under reduced motion nothing else changes.
- Toasts render one at a time inside one persistent region at the bottom centre; with the drawer open it moves left of the drawer so it never covers the drawer footer.

## Iconography

- One stroke icon set on a 24 grid, 2px stroke, round caps and joins, drawn in `currentColor` (`Icon`, names in `CC.icons`). It comes from the prototype's own set, plus five added for the redesign (`chevron`, `chevronDown`, `clock`, `archive`, `undo`) and three added in the 2026-10-19 review: `settings` (gear, the Settings nav item), `stop` (Stop a background run) and `alert` (warnings, overdue dates, errors; always next to text), plus four for sessions (2026-11-18): `lock` (permission requests, the permission pill), `file` (reading a file, file paths), `arrowDown` (Jump to latest) and `question` (Claude's questions), and `pause` (a paused message, 2026-11-21). 37 in all.
- 16px in controls, 18px in panel headings, 12px in badges and tags.
- The `spark` glyph stands for Claude: on the Claude tag, the command trigger and the assistant heading. No logo is drawn; the product name is set in type.
- Never use emoji as icons.

## Tray and app images (outside the page)

- The tray picture is a rounded tile with a prompt chevron and cursor bar (`>_`): the one mark Command Center has outside the page. It is drawn from one geometry by `design/tray/make-tray-icons.py` and shipped as static files in `handoff/v2/tray/` (Windows `.ico` at 16, 20, 24 and 32 px; macOS template and attention PNGs with `@2x`). These files hold literal colours (they are pictures, not CSS): tile blue `#4a6df0`, white glyph, attention amber `#f59e0b` with a dark `#1b1b1f` ring (Windows) or a gap (macOS, with `#b45309` on light and `#fbbf24` on dark menu bars). Every meaningful pair is 3:1 or better (`design/tray/contrast.txt`).
- Attention is the dot's presence at the top right plus the tooltip and the menu's first line in words; colour is never the only signal.

## Consuming this system

- Namespace: `CC` (global `window.CC`). React 18 must be on the page first.
- Load, in order: `tokens.css`, `components/bundle.css` (it imports the three Google Fonts), then `components/bundle.js`.
- Wrap a screen in `CC.AppShell` (or give the root the `cc-root` class) so fonts, colours and focus styles apply. Set `data-theme="dark"` on any element, or `theme="dark"` on AppShell, to switch that subtree to the dark theme.
- Props for every component are in `components/index.d.ts`; guidelines in `components/<Name>/README.md`.
