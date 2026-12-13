> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](../orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Components added or changed in v2

Props are in `design/system/project/components/index.d.ts`; each component's README and live preview are in `design/system/project/components/<Name>/`. This file gives the layer, the states and the accessibility contract in one place. Level follows the atomic rule: each layer composes only the layers below.

| Component | Level | Used by |
| --- | --- | --- |
| Choice | Atom | QuestionCard |
| SessionBadge | Atom | SessionHeader, SessionRow |
| Prose | Atom (styled wrapper) | ChatMessage plain, PermissionCard plan |
| CodeBlock | Molecule | inside Prose |
| ActivityGroup | Molecule | SessionLog |
| SessionNote | Molecule | SessionLog, drawer |
| SessionRow | Molecule | project tab, General conversations, drawer |
| PermissionCard | Organism | session page (docked, receipt in the log) |
| QuestionCard | Organism | session page |
| Composer | Organism | session page (chat) |
| SessionHeader | Organism | session page |
| SessionLog | Organism | session page (chat) |
| TerminalPane | Organism | session page (terminal) |
| StartupNotice | Organism | whole-window helper states |
| Menu, ChatMessage, AttentionPanel | changed | see the last section |

## Contracts

### Choice
- Props: `label`, `description`, `type` (radio, checkbox), `name`, `value`, `checked` / `defaultChecked`, `onChange`, `disabled`, `children` (renders below the row).
- States: default, hover, focus (ring on the whole row), selected (accent border, `accent-soft`, filled dot or check), disabled, long text.
- A11y: a native input in a label (group, arrows, Space for free); description via `aria-describedby`; 44px row.

### SessionBadge
- Props: `state` (working, waiting, idle, stopped), `children`, `pulse`.
- A11y: the word is text; the dot or icon is `aria-hidden`. Mapping to a task: idle = In review (or Waiting when the last text asks, R-CL-23); stopped and errors = Waiting for you with the reason.

### Prose and CodeBlock
- Prose: no props beyond `children`. Headings step down to 16/14px; links underlined; long words wrap; tables scroll in their own focusable region (app adds `tabindex="0" role="region" aria-label="Table; use arrow keys to scroll"`).
- CodeBlock: `code`, `language`, `onCopy`. States: default, copied (2 s), long lines, long block (max 360px, scrolls). A11y: the code is a focusable region named "Code: ‹language›; use arrow keys to scroll"; Copy is "Copy code" (visible text starts the name); "Copied to clipboard" in a status region.

### ActivityGroup
- Props: `items [{label, kind, state, detail, open}]`, `summary`, `time`, `open`, `defaultOpen`, `onToggle`.
- States: collapsed done ("4 steps"), collapsed running (shows the running step), collapsed failed ("4 steps, 1 failed"), expanded, row with output expanded, thinking row (hidden by default), long label (ellipsis).
- A11y: header is a button with `aria-expanded` and `aria-controls`, named "Steps: ‹summary›"; row with output is a button; output is a focusable region "Details of ‹label›; use arrow keys to scroll"; state in words ("Running", "Failed", hidden "Done").

### SessionNote
- Props: `kind` (result, divider, stopped, error, info), `title`, `hint`, `children`, `action`, `icon`.
- Strings: result C-CHAT-3; divider C-CHAT-4; stopped C-CHAT-8 to C-CHAT-11; error C-CHAT-5 to C-CHAT-7 (Try again only when Claude never got the message).
- A11y: `error` is `role="alert"`; the others are plain text in the log.

### SessionRow
- Props: `title`, `state`, `owner {label, color}`, `line`, `time`, `view`, `href` / `onOpen`.
- A11y: one link or button named "title, owner, state, line, time, view" in visible order; at least 44px; below 480px the badge, time and view sit under the text.

### PermissionCard
- Props: `state` (pending, allowed, always, denied, cancelled, lost, unreadable), `kind` (command, edit, read, web, plan, other), `title`, `what`, `tool`, `summary`, `code`, `path`, `diff`, `rule`, `ruleScope`, `note` / `onNoteChange` / `noteOpen`, `onAllow`, `onAlways`, `onAllowAsk` (plan), `onDeny`, `busy`, `disabled`, `docked`, `time`, `children`.
- States: pending for each kind, note open, busy, disabled (helper unreachable: C-CHAT-15), the five receipts, plan pending and its receipts, narrow, light and dark.
- Buttons (C-PERM-5, C-PLAN-2): Allow once · Always allow (only with `rule`) · Deny; plan: Start with Accept edits · Start and ask before edits · Keep planning.
- Parts (TR-044, new): `.cc-prompt__head` (icon, heading, tool tag), `.cc-prompt__scroll` (summary, command, path or diff, plan text, then the note link or the note box) and `.cc-prompt__foot` (the rule line `.cc-prompt__rule`, then `.cc-prompt__actions` with the buttons). **Docked, only the middle scrolls**: the head and the foot are `flex: none`, the middle is `flex: 1 1 auto; min-height: 0; overflow-y: auto`; the foot has a top border and the card surface. The rule moved above the buttons (it was below) so Always allow is never pressed without its rule in view; "Tell Claude what to do instead" moved into the middle, so it scrolls with the body.
- Docked size (TR-044): at most `min(60vh, 520px)`; shrinks to the room the dock has; never below the `dock-min` token (15rem, 20rem under 480px). Not docked (receipts, previews): natural height, no scroller.
- A11y: pending is a `section` named by its heading (`tabIndex -1`), described by its body; receipt is a `group` whose name is the question line plus the outcome. Command and diff are focusable scroll regions; the diff sign is text. No colour-only state. Deny is neutral (nothing is destroyed). Tab order follows the visual order: heading, command or diff, note link (or note box), Allow once, Always allow, Deny. The middle scroller needs no `tabindex`: Chromium 130 and later (Electron 33 and later) makes a scroller without focusable children keyboard-focusable; if the app ships an older Chromium, add `tabIndex 0` and `role="group"` named by the heading to `.cc-prompt__scroll` (technical fact not confirmed here).

### QuestionCard
- Props: `questions [{id, header, question, multi, options [{label, description}]}]`, `answers {id: {values, other}}`, `onChange(id, answer)`, `onSubmit`, `state` (pending, answered, cancelled, lost), `busy`, `docked`, `time`, `title`.
- Rules: 1 to 4 questions, 2 to 4 options each plus Other (C-Q-2); Other with no text is not an answer; **Send answers** is disabled with "Answer every question to send." shown and linked; no Skip.
- Parts (TR-044): `.cc-prompt__head`, `.cc-prompt__scroll` (the questions), `.cc-prompt__foot` > `.cc-prompt__actions` (Send answers and its reason). Docked, the head and the foot never scroll; the questions do. Same size rule as PermissionCard.
- A11y: each question is a `fieldset` with a `legend`; native radio or checkbox groups; Send's reason is its description; the answered receipt is a definition list.

### Composer
- Props: `value`, `onChange`, `onSend`, `onStop`, `working`, `waiting`, `readOnly`, `disabledReason`, `disabledAction`, `mode`, `onModeChange`, `models`, `model`, `onModelChange`, `lockedMode`, `placeholder`, `hint`, `sendLabel`, and, new in TR-041 (the source of truth is `design/system/project/components/index.d.ts`):
  - `paused?: Array<{ id, text, sendError?, busy? }>`, `queued?: Array<{ id, text, busy? }>`. Rows show paused first, then queued, in one list. A message that moves between the two arrays with the same `id` keeps its row, so an open edit box and focus survive (spec point 5). `sendError` is the reason only; the component writes C-CHAT-29 around it.
  - `onSendPaused(id)`, `onRemovePaused(id)`, `onRemoveQueued(id)`, `onEdit(id)` (paused and queued rows), `onResume()`, `onRemoveAllPaused()`.
  - `editing?: { id, text, busy? }` with `onEditChange`, `onEditSave`, `onEditCancel`. The kind (paused or queued) comes from the list that holds `id`, so there is no `kind` prop. Enter, Shift+Enter, Escape and IME are handled inside the box; Save is off while `text` is blank.
  - `pausedBusy?: 'resume' | 'removeAll'`, `pausedDisabled?: { all?, send? }` (`all` = C-CHAT-15; `send` = C-CHAT-16 and C-CHAT-17; the reason text is `disabledReason`), `note?: string` (C-CHAT-33).
  - `onRemoveQueued` is unchanged in name; the old "Remove queued message: ‹words›" name is gone (see A11y).
- States: idle, typing, working (Stop plus "Queue message", queue rows tagged "Queued" with Edit and Remove), **paused** (the line C-CHAT-26 with Resume and Remove all; rows tagged "Paused" with Send, Edit, Remove; one or several; with a failed send; long text cut at 4 lines), **editing** a paused or a queued row (Save off while blank; Resume, Remove all and other rows' Edit off with C-CHAT-30), a press on its way, **note** shown (C-CHAT-33), waiting (hint), disabled with each reason, read-only (archived), locked mode (general conversation: fixed Read-only tag), pill menu open, long text (grows to 220px), narrow.
- A11y: hidden label "Message to Claude"; hint and reason via `aria-describedby`; pills are menu buttons named "‹value›, permission mode" / "‹value›, model"; mode and model lists are radio menus; Stop and Send are real buttons. The paused and queued list is named "Paused messages", "Queued messages" or "Queued and paused messages"; each row is a `group` named "Paused: " or "Queued: " plus the first 60 characters (cut with "…"); Send, Edit and Remove inside keep their short names. Resume is "Resume: send the paused message" ("Resume: send 3 paused messages in order"), Remove all is "Remove all: remove the paused message" ("Remove all: remove 3 paused messages"); both start with the visible word. The edit box is named "Edit paused message" or "Edit queued message", described by "Enter saves · Shift+Enter for a new line · Esc cancels"; its visible caption is "Editing message" (CR-V2-09 asks the product owner to align them). Buttons switched off by C-CHAT-30, C-CHAT-15 to C-CHAT-17 point at the visible reason with `aria-describedby`. **Nothing in the composer is a live region**: the app writes C-CHAT-26, C-CHAT-29, C-CHAT-32, C-CHAT-33 and C-CHAT-34 into `SessionLog` `status`, once each. **Focus belongs to the app** (session-view "Screen readers"): Edit moves it into the box with the caret at the end; Save and Cancel return it to that row's Edit; after Send or Remove it goes to the next row's first button or the message box; after Resume and Remove all to the message box. All buttons are 44px tall.
- The mode menu is exactly Ask, Accept edits, Auto, Plan (TQ-016 = A).

### SessionHeader
- Props: `title`, `crumbs`, `state`, `pulse`, `activity`, `folder`, `fullFolder`, `view`, `onViewChange`, `viewDisabled`, `menu`, `editing`, `draft`, `onDraftChange`, `onCommit`, `onRename`, `readOnly`.
- Menu (C-SES-3): Stop (only while working), Open folder, Close (never stops Claude); project and general sessions also Delete session (Q-061, assumed).
- States: working, waiting, idle, stopped; editing the title; read-only (no pen, View locked); long title; long folder (ellipsis); narrow.
- A11y: `header`; breadcrumb nav "Session location"; `h1` focusable for focus on open; pen swaps in a text field named "Session title" (blur saves, Escape reverts, empty reverts; a task session renames the task); View is a radio group named "View".

### SessionLog
- Props: `children`, `working {activity, elapsed, pulse}`, `waiting`, `jump`, `jumpLabel`, `onJump`, `status`, `label`.
- Size (TR-044): `flex: 1 1 0` with `min-height: var(--session-log-min)` (6rem). It is the first part to give up room, but never below that floor. The log is a size container (`container-type: size`); while it is under 12rem high, New messages moves from the centre to the right edge, clear of the status line.
- A11y: `role="log"` with `aria-live="off"`, focusable, named "Session messages"; a separate `role="status"` region carries the announcements. "New messages" appears only when Juan scrolled up.

### TerminalPane
- Props: `state` (connecting, live, exited, reconnecting, failed), `children` (xterm host), `leaveKey` (default "Ctrl+] or Ctrl+[", two combinations joined by " or "; pass "Cmd+] or Cmd+[" on a Mac), `exitCode`, `reason`, `onRestart`, `onRetry`, `onCopy`, `copyDisabled`, `pasteHint`, `keysDescription` (new, TR-038), `label`.
- Strings: C-TERM-1 (bar: "Ctrl+] or Ctrl+[ moves focus out of the terminal"), C-TERM-2 (exited, Start again), C-TERM-3 (reconnecting); connecting "Starting Claude…" (C-START-24).
- A11y: `section` "Claude terminal" (`label`); the screen is a `group` named "Terminal input and output" (C-TERM-4) and described by "Press Control plus right bracket or Control plus left bracket to leave." (C-TERM-5, `keysDescription`; by default worded from `leaveKey`, so Cmd keys give the Command wording); the app handles the keys in xterm's custom key handler by physical key, so Claude never receives them (DQ-012); status lines `role="status"` (`alert` for failed); Copy selection disabled until text is selected, with a hidden reason. xterm `screenReaderMode` off; the Chat view is the alternative.

### StartupNotice
- Props: `title`, `children`, `reason`, `logPath`, `onCopyPath`, `actions`, `icon`.
- Strings: C-HLP-12 to C-HLP-14. A `main` landmark with an `h1`; start focus on Try again. Served by Electron without the helper (see README, risk 1).

## Changed
- **Menu:** items `checked` (radio menu), `desc`; props `placement="up"`, `showLabel`, `triggerLabel`, `disabled`. Focus moves into the list on open (Enter, Space, Arrow Down), Home and End work, Escape and choosing return focus to the button, Tab or a click elsewhere closes. Applies to every Menu, including the v1 Move menu.
- **ChatMessage:** `variant="plain"` (Claude: no bubble, full width, Prose) and `streaming` (`aria-busy`). Defaults unchanged.
- **AttentionPanel:** item `kind` (permission, question) shows a tag with an icon; `countLabel` replaces "N questions". Defaults unchanged. TaskCard and Banner need no change (one new Banner use: the helper banners, tones `accent` and `neutral` with Close).
