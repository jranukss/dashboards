# Decisions

Juan's answers to the questions in `open-questions.md`. Each entry is dated, names the question it answers, and lists every file it changed. A decision here is settled: requirements follow it, and it is never asked again.

Earlier decisions made before this folder existed live in the project memory (`work-dashboard-project.md`) and in `SPEC.md`; they are summarised in `README.md` under "Settled decisions".

## 2026-10-17

### Q-001 · "Run task with Claude" button and dialog → A
Remove the "Run task with Claude" header button (Home and project pages). The run dialog survives only as **More options** in the task drawer, for that one task (no task picker).
Changed: screens/home.md, screens/project-board.md, screens/project-context.md, screens/task-drawer.md, screens/dialogs.md, flows/start-task-with-claude.md, components/organisms/PageHeader.md, components/organisms/Dialog.md, components/molecules/Segmented.md, README.md.

### Q-002 · Branch, worktree and pull request options → A
Not in v1. Claude runs in the project folder as it is. R-CL-7, R-GIT-1 to R-GIT-6 and R-TASK-5(f) move to LATER. More options holds only the prompt and Runs in.
Changed: screens/dialogs.md, screens/task-drawer.md, flows/start-task-with-claude.md, flows/move-task.md, components/organisms/Board.md, README.md.

### Q-003 · Respond for desktop sessions → A
Respond opens the Claude desktop app at that conversation for desktop sessions; Command Center never starts a process on them. The in-dashboard reply box appears only for background runs while Claude waits. Home's Waiting for you items show one button.
Changed: components/molecules/TaskCard.md, components/organisms/AttentionPanel.md, screens/task-drawer.md, screens/home.md, flows/answer-claude.md.

### Q-004 · Manual move vs detected status → A
A manual move of a task with a Claude conversation sticks until Claude shows new activity in that session; then live status takes over again.
Changed: components/organisms/Board.md, components/organisms/BoardColumn.md, components/molecules/TaskCard.md, flows/move-task.md, screens/project-board.md.

### Q-005 · Counting Done → B
Done counts and shows only tasks done in the last 7 days (rolling). The Done lane ends with "Show older (N)". Applies to the Home Done tile, project status bars, project cards and Done lanes; open-task counts (sidebar, Board tab) never include Done.
Changed: components/molecules/StatTile.md, components/molecules/StatusBar.md, components/organisms/ProjectCard.md, components/organisms/Board.md, components/organisms/BoardColumn.md, components/molecules/Tabs.md, components/organisms/Sidebar.md, screens/home.md, screens/project-board.md, screens/general-tasks.md.

### Q-006 · Deleting a project → A
Deleting a project deletes its tasks too. A confirmation shows the task count; after deleting, a 10-second Undo restores the project and its tasks. The folder on disk is never touched.
Changed: screens/project-context.md, screens/dialogs.md, flows/delete-project.md.

### Q-007 · Where Settings lives → A
A **Settings** item at the bottom of the sidebar, next to the connection status lines, which also link to it (Settings → Machine).
Changed: components/organisms/Sidebar.md, screens/settings.md (new), README.md. Opened Q-040, Q-041, Q-042.

### Q-008 · Archiving with live Claude sessions → A
Archiving stops background runs (their session ids are kept) and leaves conversations in the Claude desktop app running there. The Archive confirmation and the archived banner say exactly which is which.
Changed: flows/archive-and-unarchive.md, screens/archived-project.md, screens/dialogs.md, screens/task-drawer.md, components/organisms/Banner.md. Opened Q-038, Q-039.

## 2026-10-17 (second round: every remaining question)

Unless noted, Juan picked the recommendation. "Changed" lists the files whose requirements were turned from "assumed" into settled or rewritten.

| Question | Answer | What it settles | Changed |
| --- | --- | --- | --- |
| Q-009 | A | Due dates groups: Overdue · Today · Tomorrow · Next 7 days · Later, plus a collapsed No due date. | screens/due-dates.md, components/molecules/DueRow.md |
| Q-010 | A | Sidebar Due dates count = tasks due today or overdue; hidden at zero; red when anything is overdue. | components/organisms/Sidebar.md, components/molecules/NavItem.md, screens/due-dates.md |
| Q-011 | A | Due dates filter: All tasks · General tasks · each project. | screens/due-dates.md |
| Q-034 | A | Due date is a date picker plus Clear. | screens/dialogs.md, screens/task-drawer.md, flows/add-task.md |
| Q-012 | A | Priorities: None · Low · Medium · High. | components/molecules/Segmented.md, components/molecules/TaskCard.md, screens/dialogs.md, screens/task-drawer.md |
| Q-013 | A | Drawer and Context fields save when the field is left; Escape reverts. CLAUDE.md keeps its explicit Save. | screens/task-drawer.md, screens/project-context.md, screens/settings.md, atoms TextInput, TextArea, Select, Swatch, molecules Segmented |
| Q-016 | A | Delete task happens at once, with a 10-second Undo. | screens/task-drawer.md |
| Q-033 | A | Add task preselects the last project used (outside a project page or General tasks). | screens/dialogs.md, flows/add-task.md, screens/due-dates.md |
| Q-014 | A | An archived project's tasks open the drawer read-only. | screens/archived-project.md, screens/task-drawer.md, components/molecules/TaskCard.md |
| Q-015 | A | The Archive confirmation warns about tasks due in the next 7 days. | screens/dialogs.md, flows/archive-and-unarchive.md |
| Q-030 | A | The folder can change only when nothing is In progress or Waiting; linked conversations keep their old folder; a folder used by another project is refused. | screens/project-context.md |
| Q-035 | A | A new project gets the least-used colour. | flows/add-project.md, screens/dialogs.md |
| Q-021 | A | Keep "Claude is working on" on Home and add it to the design system as a component. | screens/home.md, components/organisms/ClaudeWorkingPanel.md (new), README.md |
| Q-022 | A | No automatic moves for general tasks; the live line shows only while Claude is replying. | screens/general-tasks.md, flows/general-task-conversation.md, components/molecules/TaskCard.md |
| Q-023 | A | Done cards and general cards show Open conversation if a conversation exists, otherwise no button. | components/molecules/TaskCard.md, screens/general-tasks.md |
| Q-032 | A | "Mark viewed" is dropped. | components/organisms/AttentionPanel.md, screens/task-drawer.md |
| Q-019 | A | Command bar shows "Reading…" with Enter disabled; after 20 s or a failure it offers Edit in form. | flows/command-bar.md, screens/dialogs.md |
| Q-020 | A | Full command set: add task, start in Claude, note / sync, talk to Claude about, open a page or project, move a task. | flows/command-bar.md, screens/dialogs.md |
| Q-029 | A | Enter sends and Shift+Enter adds a line, in every composer. | ChatPanel, screens/task-drawer.md, screens/weekly-sync-notes.md, flows/answer-claude.md, flows/file-weekly-note.md |
| Q-036 | A | "Respond" everywhere; "Send reply" only on the send button. | TaskCard, AttentionPanel, Toast, screens/dialogs.md |
| Q-024 | C | A desktop launch never times out; after 2 minutes the card offers Try again. Replaces R-CL-5's 15-minute rule. Opened Q-043. | flows/start-task-with-claude.md, components/molecules/TaskCard.md, screens/task-drawer.md |
| Q-025 | A | One toast at a time (5 s, 10 s with an action, pause on hover or focus; "Claude needs an answer" stays until handled). | components/molecules/Toast.md, flows/answer-claude.md |
| Q-026 | A | A meeting that has started shows as "Now" with Join until it ends. | components/molecules/MeetingRow.md, components/organisms/AgendaPanel.md |
| Q-027 | A | Projects are listed alphabetically (ignoring case) in the sidebar and on Home. | Sidebar, ProjectCard, screens/home.md, flows/add-project.md |
| Q-017 | B | Theme follows Windows, with Light / Dark / System in Settings. | components/templates/AppShell.md, screens/settings.md |
| Q-018 | A | Widths down to 360px are supported; the sidebar goes behind a menu button. | AppShell, Sidebar, screens/home.md, screens/project-board.md |
| Q-028 | A | Empty project cards say "No tasks yet" or "All done". | components/organisms/ProjectCard.md |
| Q-031 | "Forget this" | Juan's exact words: **"Forget this"**. Reading (to be confirmed by the coordinator with Juan): drop the feature for v1. No Link or Unlink in the drawer and no "Claude sessions not linked to a task" list. R-CL-13, R-CL-14 and R-CL-15 move to LATER. | screens/task-drawer.md, screens/project-context.md, flows/start-task-with-claude.md, README.md |
| Q-037 | A | A task changes project only while it has no Claude session in a project folder; moving to General turns Waiting for you and In review into In progress. | screens/task-drawer.md |
| Q-038 | A | After unarchiving, stopped background runs show in Waiting for you with "Stopped when the project was archived. Respond to continue." | flows/archive-and-unarchive.md, screens/archived-project.md, screens/task-drawer.md, flows/delete-project.md |
| Q-039 | A | Archived projects keep being followed quietly: no toasts, notifications or Home counts. | screens/archived-project.md, flows/archive-and-unarchive.md, ClaudeWorkingPanel |
| Q-040 | A | A default permission mode in Settings → Claude, plus a per-project override on the Context tab. Opened Q-045. | screens/settings.md, screens/project-context.md, screens/dialogs.md |
| Q-041 | B | `acceptEdits` by default; `auto` ("Allow commands") is an opt-in per project, with a warning. | screens/settings.md, screens/project-context.md |
| Q-042 | B (not the recommendation) | Claude Code hooks are installed automatically on first run. This needs a **written exception to R-DATA-2** (Command Center may add and remove only its own hook entries in Claude Code's user `settings.json`) and to R-RUN-2 (the hook endpoint accepts token-bearing local requests without an Origin). Polling stays as the fallback. Opened Q-044. | flows/install-claude-hooks.md (new), screens/settings.md, README.md |

## 2026-10-17 (third round)

| Question | Answer | What it settles | Changed |
| --- | --- | --- | --- |
| Q-031 | Confirmed | The reading of "Forget this" is confirmed: Link / Unlink and the unlinked-sessions list are dropped from v1; R-CL-13 to R-CL-15 are LATER. | open-questions.md (reading no longer pending), README.md |
| Q-043 | A | Moving a card out of In progress (drag or Move to) cancels its pending desktop launch: no session is linked to it later, and the card shows Start in Claude again. | flows/start-task-with-claude.md, flows/move-task.md, components/molecules/TaskCard.md, screens/task-drawer.md |
| Q-044 | A | Removing the hooks sticks: Command Center never reinstalls them on its own; only "Install hooks" in Settings adds them back. | flows/install-claude-hooks.md, screens/settings.md |
| Q-045 | A | The default permission mode is always Accept edits; "Allow commands" is per project only, and Settings lists those projects. | screens/settings.md, screens/project-context.md |

## 2026-10-19 · Change requests from the ux-designer

These are not Juan's decisions. They are design-review fixes that follow sources already settled; the product owner accepted them. CRs that need Juan became questions.

| CR | Outcome and what changed | Files |
| --- | --- | --- |
| CR-001 from ux-designer, accepted | "Open in Claude uses: A terminal" applies only to sessions Command Center started; desktop sessions always open in the desktop app (R-CL-32, Q-003). Caption added; AC5 rewritten around a background run. | screens/settings.md |
| CR-002 from ux-designer, accepted | Read-only drawer: Close, plus Open in Claude while a desktop conversation still runs (Q-008); Open folder removed; AC9 reworded. | screens/task-drawer.md |
| CR-003 from ux-designer, accepted | Background runs and general conversations read "Open a copy in Claude", caption "Claude desktop imports a copy of this conversation." (R-CL-31); "Open in a terminal" when Settings picks a terminal. | screens/task-drawer.md |
| CR-004 from ux-designer, accepted | Banner rule: one-time notices have Close; banners for a condition that still holds do not. Hooks notice action renamed "Open Settings". | components/organisms/Banner.md, flows/install-claude-hooks.md |
| CR-005 from ux-designer | Needs Juan: Q-046. | open-questions.md, components/molecules/Toast.md |
| CR-006 from ux-designer | Needs Juan: Q-047. | open-questions.md, components/molecules/Toast.md |
| CR-007 from ux-designer | Needs Juan: Q-048. | open-questions.md, components/atoms/LiveDot.md |
| CR-008 from ux-designer | Needs Juan: Q-049. | open-questions.md, flows/move-task.md |
| CR-009 from ux-designer, accepted | Done tile label "Done · 7 days" (read "Done in the last 7 days, N"); the lane header stays "Done". | components/molecules/StatTile.md, screens/home.md, components/organisms/BoardColumn.md |
| CR-010 from ux-designer, accepted | Copy fixes: archived banner order; "Nothing else due in the next 7 days."; "Oct · Sat"; visible "Show" label; Settings conditional removed and "at 360px"; CLI banner says how to fix; "Couldn't save: ‹reason›. Your change is still here; try again."; command bar footer "Enter to ‹action›". | screens/archived-project.md, screens/due-dates.md, components/molecules/DueRow.md, screens/settings.md, screens/dialogs.md |
| CR-011 from ux-designer, accepted | Empty board: the lane's Add task row hides while Pending's EmptyState shows; on General tasks the EmptyState sits inside Pending. | screens/project-board.md, components/organisms/BoardColumn.md, screens/general-tasks.md |
| CR-012 from ux-designer, accepted | The in-app notification is the warning toast; Windows notification title, body, click and once-per-question rule defined. | flows/answer-claude.md, components/molecules/Toast.md |
| CR-013 from ux-designer | Heads-up only; README "Design gaps" is updated when the list arrives. | none |
| CR-014 from ux-designer, accepted | A background run stopped by archiving shows in Waiting for you on the archived board from that moment, with "Stopped when the project was archived", no pulse and no Respond; unarchiving needs no move (follows Q-038, Q-039). | screens/archived-project.md, flows/archive-and-unarchive.md, screens/task-drawer.md |
| CR-015 from ux-designer, accepted | The drawer's Delete reads "Delete task"; the toast stays "Deleted ‹task›" with Undo. | screens/task-drawer.md |
| CR-013 follow-up | README "Design gaps" updated from the designer's closed list; Combobox (new molecule) added to the inventory as not reviewed. | README.md |
| CR-013 follow-up (2) | Drawer In progress and In review states confirmed drawn (canvas 1792459801-21c7); Combobox requirement written. | README.md, components/molecules/Combobox.md, components/atoms/Select.md |

## 2026-10-19 · Juan's answers (fourth round)

| Question | Answer | What it settles | Changed |
| --- | --- | --- | --- |
| Q-046 | A | The question toast steps aside while another toast shows and comes back after it. Two or more questions merge into one toast, "Claude needs answers in ‹N› tasks", whose Respond opens Home at Waiting for you. Opened Q-050. | components/molecules/Toast.md, flows/answer-claude.md, screens/dialogs.md |
| Q-047 | A | Toasts with an action (Undo, View, Open) have no timer: they stay until closed or replaced. Toasts without an action close after 5 s. Ctrl+Z runs Undo while an Undo toast shows (not inside a text field). Undo is possible only while its toast shows. Replaces the 10 s in Q-016, Q-006 and Q-025. | components/molecules/Toast.md, screens/dialogs.md, screens/task-drawer.md, flows/delete-project.md, flows/archive-and-unarchive.md, screens/project-context.md, README.md |
| Q-048 | A | A LiveDot pulses 3 times (within 5 s) when its state starts or changes, then stays steady with a static ring; no pulse under reduced motion. Nothing pulses continuously. Opened Q-051. | components/atoms/LiveDot.md, components/molecules/StatTile.md, components/organisms/AttentionPanel.md, components/organisms/ClaudeWorkingPanel.md, screens/home.md, screens/project-board.md, flows/answer-claude.md, README.md |
| Q-049 | D | Clicking or tapping the card's grip without dragging, or Enter on it, opens the Move menu (Move to top, Move up, Move down, Move to bottom, Move to ‹status›). No Position control in the drawer. | flows/move-task.md, components/molecules/TaskCard.md, components/organisms/Board.md, screens/task-drawer.md |
| DQ-005 (ux-designer's question) | A | The drawer title shows as a heading with an "Edit title" pen; the pen turns it into a field that saves on Enter or leaving, reverts on Escape; no pen when read-only. | screens/task-drawer.md |
| Q-050 | A | A question toast waits behind any toast that has an action and shows when it closes; it never replaces one. | components/molecules/Toast.md |
| Q-051 | A | Dots already in their state show steady when a page opens; only a change seen while the page is open pulses. | components/atoms/LiveDot.md |

## 2026-10-19 · Change requests from the tech lead

| TR | Outcome and what changed | Files |
| --- | --- | --- |
| TR-001 from tech lead, accepted | "The deep link fails" means: no `claude:` handler is registered, or the opener process fails to start. A link that opens the app somewhere unexpected cannot be detected and gets no automatic fallback. The background offer on Start fires only when no handler is registered; an opener failure there shows "Couldn't start Claude: ‹reason›". Narrows R-CL-43's "app version changes behaviour" to what can be detected. | flows/answer-claude.md, flows/start-task-with-claude.md |
| TR-002 from tech lead, accepted | Settings → Claude gains a "Windows notifications" row (On / Off with Turn on / Blocked); the permission is asked only from Turn on; notifications show only while a Command Center tab is open. | screens/settings.md, flows/answer-claude.md |
| CR-016 from ux-designer, accepted | The Windows notifications button reads "Turn on notifications" (buttons say what happens). | screens/settings.md |
| TR-004 from tech lead | Needs Juan (confirmation): Q-052 (model scope) and Q-053 (cost line). A decision relayed by the tech lead is not recorded as Juan's until the coordinator confirms it; settings.md is unchanged meanwhile. | open-questions.md |

## 2026-10-19 · Juan's answers (fifth round)

| Question | Answer | What it settles | Changed |
| --- | --- | --- | --- |
| Q-052 | B (Juan, also his answer to the tech lead's TQ-002) | One "Claude model" field in Settings drives the Weekly sync Assistant, the command bar and the calendar refresh. TR-004 accepted. | screens/settings.md, components/atoms/Select.md |
| Q-053 | A | A read-only cost line under the model field: Command Center's own `claude -p` calls over the last 7 days, total and per feature; never Juan's own sessions. | screens/settings.md |

## 2026-11-08 · Change requests from the tech lead

| TR | Outcome and what changed | Files |
| --- | --- | --- |
| TR-027 from tech lead, accepted (option A) | Spike T12.02 showed hooks take effect at once in already-running sessions on install and stop at once on removal, and that the desktop Code tab fires user hooks. First run step 4 now says hooks take effect at once with no restart (a session already running is linked by polling, R-CL-11); Removal step 3 adds "Running sessions stop sending events at once; polling keeps them updated."; the Why section states the hooks' reach and that only a `permission_prompt` Notification means "Approve the step in Claude" (matches R-CL-27); "no events received" counts any session; acceptance criteria 10 to 12 added. No Juan-facing copy changed; opened Q-054 (disclosure, non-blocking). Not Juan's decision: a correction to match observed behaviour. | flows/install-claude-hooks.md, open-questions.md |

## 2026-11-18 · Juan's v2 decisions (recorded from plan/v2/decisions.md, passed on by the main thread)

Settled by Juan for v2 and not asked again here: Electron app with Claude Code inside (chat by default, terminal, same session, from a task, a project or a general conversation); TQ-009 A (desktop hand-off removed, linked tasks continue in the app), TQ-010 A, TQ-011 A, TQ-012 B (sessions keep running after quit, background helper), TQ-013 A ("In the background" = an unopened in-app session), TQ-014 A (external terminal removed), TQ-015 A, TQ-016 A (Ask, Accept edits, Auto, Plan; no bypass); TQ-017 A and TQ-018 A applied by the main thread with the recommendation. TQ-019 is open (planned A). They change v1's Q-003 (Respond opens the desktop app) and Q-008's desktop half (desktop conversations keep running) into history; see v2/changes-to-v1.md. Changed: v2/README.md (new).

## 2026-11-18 · Change request from the tech lead (v2)

| TR | Outcome and what changed | Files |
| --- | --- | --- |
| TR-035 item 1 from tech lead, accepted with changes | Start in Claude opens an in-app chat with the task as the first message (whole text: the R-OS-24 cap was only for desktop links). More options: Prompt, Permissions (Ask, Accept edits, Auto, Plan; default the project's mode), Model, Opens in (Chat, Terminal, Don't open); nothing remembered between opens. Model default: Needs Juan, Q-058 (the proposed "Settings model" would widen Q-052); written with Claude Code's default. Wording in v2/copy.md C-START-*. | v2/flows/start-in-claude.md, v2/copy.md, v2/changes-to-v1.md |
| TR-035 item 2, accepted in part, Needs Juan in part | One session per task for its whole life: accepted (v1 R-CL-10, R-CL-12, Q-031). Where project sessions are listed: Needs Juan, Q-055 (touches the settled two-tab rule). General conversations: Needs Juan, Q-056. Whether sessions without a task show on Home: Needs Juan, Q-057. Session to task: Q-060 (written as not in v2). Delete a session: Q-061. | v2/sessions.md, v2/flows/project-and-general-sessions.md, open-questions.md |
| TR-035 item 3, accepted as built | Pending permission, question or plan card = Waiting for you; a finished turn whose last 300 characters ask a question = Waiting for you (v1 R-CL-23 unchanged). The card line is per tool ("Run `npm test`?"), not "Allow Bash?". | v2/sessions.md rules 5 to 11 |
| TR-035 item 4, accepted with copy | All strings written: permission, question and plan cards; toasts reuse v1's one "Claude needs an answer" toast so merging (Q-046) still works; OS notification; switch confirm; Claude Code version line; data folder line; desktop launch history line. Product rules added: no toast or notification for the session Juan is looking at; switching stops a turn without "Stopped by you". | v2/copy.md, v2/flows/answer-claude.md, v2/flows/switch-view.md |
| TR-035 item 5, accepted with changes | No dialog on quit (TQ-012 B). Machine row, Stop confirm, stopped reasons, failure states, update banner written. Changes: the helper count and confirm count only sessions working or waiting; only those get a stopped reason (idle ones keep their status); closing a view never stops Claude. One-time notice: Q-062 (written with it). Quit and stop Claude: Q-063 (written with it; Stop alone restarts the helper, so the Mac update needs it). TQ-019 left to Juan; notification copy ready if B. | v2/flows/background-helper.md, v2/copy.md, v2/sessions.md rules 12 to 17 |
| Product owner's call (not Juan's): v1 "Allow commands" renamed "Start Claude in Auto mode" | Same thing, same name: TQ-016 calls the mode Auto. Meaning and warning unchanged (Q-041, Q-045). | v2/changes-to-v1.md, v2/copy.md C-SET-6 |
| Product owner's call: v2 area | v2 requirements live in `product/v2/`; v1 files stay as the v1 record until v2 starts, then v2/changes-to-v1.md is applied in one commit. README.md gains a v2 pointer. | README.md, v2/* |

## 2026-11-19 · Assumed answers, pending Juan (main thread, unattended run)

Juan was asleep; the main thread assumed these to keep v2 moving and will ask him to confirm in the morning. **Not Juan's decisions yet**: if he answers otherwise, every file below changes back. Each one equals the recommendation already in `open-questions.md`.

| Question | Assumed | What it settles for now | Changed |
| --- | --- | --- | --- |
| Q-055 | C | Project page gets a third tab, Claude sessions, with a count of sessions waiting for Juan. | v2/flows/project-and-general-sessions.md, v2/sessions.md, v2/changes-to-v1.md, v2/copy.md C-SES-13, C-SES-14 |
| Q-056 | A | General conversations both on general tasks (v1) and free-standing under the sidebar item General conversations. | v2/flows/project-and-general-sessions.md, v2/sessions.md, v2/copy.md C-SES-12, C-SES-15 to C-SES-18 |
| Q-057 | A | Sessions without a task show on Home's Waiting for you and Claude is working on, count in the header and panel, raise toasts and notifications. | v2/sessions.md rule 3, v2/flows/answer-claude.md, v2/changes-to-v1.md, v2/copy.md C-HOME-* |
| Q-058 | A | New sessions use Claude Code's own default model. | none (already written so) |
| Q-059 | A | Archiving stops every working or waiting session; conversations kept. | v2/copy.md C-PERM-15 |
| Q-060 | A | No "make it a task" in v2. | none |
| Q-061 | A | Delete session with Undo; transcript untouched. | none |
| Q-062 | B, then answered A by Juan 2026-11-19 (see below) | One-time closable notice when the first session starts (superseded: no notice). | none |
| Q-063 | B, confirmed by Juan 2026-11-19 | Quit and stop Claude, with the Stop confirm ("Stop and quit"). | none |
| Q-064 | A | Result line is duration only. | none |
| DQ-010 (designer's; was DQ-006) | A | A session is a full page, `/sessions/:id`. | v2/screens/session-view.md (status, exits) |
| DQ-011 (designer's; was DQ-007) | A | Pending cards and queued messages dock above the composer. | v2/screens/session-view.md, v2/flows/answer-claude.md |
| DQ-012 (designer's; was DQ-008) | A, then answered by Juan 2026-11-19: Ctrl+] / Ctrl+[ (see below) | Ctrl+Shift+M moves focus out of the terminal (superseded). | v2/copy.md C-TERM-1, v2/screens/session-view.md |
| DQ-013 (designer's; was DQ-009) | A | The terminal follows the light and dark theme. | v2/screens/session-view.md |

## 2026-11-19 · Change requests from the ux-designer (v2, TR-036)

Relayed by the main thread (the designer's SendMessage failed; `design/review/po-requests.md`). Not Juan's decisions.

| CR | Outcome and what changed | Files |
| --- | --- | --- |
| CR-V2-01 from ux-designer, accepted with changes | All strings added with IDs: Queue message (C-CHAT-14), composer hints C-CHAT-19, C-CHAT-20 (plural added), log lines C-CHAT-21, C-CHAT-22, "New messages" C-CHAT-23, question card heading C-Q-0, note toggles C-PERM-11, C-PLAN-5 (disclosure buttons, not links), cancelled receipts C-PERM-12 plus C-PERM-13 to C-PERM-15 for the other ways Command Center cancels a request (restart, switch, archive), Copy path in C-HLP-3, sidebar "General conversations" C-SES-12, tab "Claude sessions" C-SES-13, General empty state and page lines C-SES-15 to C-SES-18. Deny now sends at once; the note is optional behind the toggle. | v2/copy.md, v2/flows/answer-claude.md, v2/screens/session-view.md |
| CR-V2-02 from ux-designer, accepted (DQ-007 A, assumed) | Pending cards dock above the composer, oldest first, max 60% of the window, scrolling inside; no "1 request waiting" jump control. Queued messages sit above the input box tagged Queued with Remove. Answered cards leave a receipt in the conversation. AC 2 and 3 rewritten, AC 11 and 12 added. | v2/screens/session-view.md, v2/flows/answer-claude.md |
| CR-V2-03 from ux-designer, accepted with changes | Header "Claude is waiting for you in ‹n› sessions" (C-HOME-1), panel "‹n› waiting" (C-HOME-2), row tags Permission (plan included) and Question, plus **Stopped** for stopped or error rows the CR did not cover (C-HOME-3), owner line for sessions without a task (C-HOME-4). Count rule: header = panel, one per session. The CR's "header = panel = tile" conflicts with v1's "tile = sum of project cards": opened Q-065, written with the tile counting tasks only. | v2/copy.md, v2/sessions.md, v2/changes-to-v1.md, open-questions.md |
| CR-V2-04 from ux-designer, accepted | Third tab Claude sessions with the waiting count; line "‹n› waiting for you · ‹n› working" and New session above the list; sidebar General conversations (no count); New session and New conversation open at once with no dialog; header links per owner; drawer row for a general task's conversation. | v2/flows/project-and-general-sessions.md, v2/changes-to-v1.md, v2/copy.md |
| CR-V2-05 from ux-designer, accepted with changes | Restart now opens the Stop confirm when sessions work or wait, but with its own title and button (C-HLP-19 "Restart the background helper?", **Restart helper**: buttons say what happens); with none it restarts at once. Stop restarts at once; no "stopped" page. The full-window pages' path to Electron main is passed to the tech lead (plan/v2/requests.md). | v2/flows/background-helper.md, v2/copy.md |
| Product owner's call (not Juan's): Respond focus | Respond now lands on the oldest docked card's heading, not on Allow once, so a repeated Enter never approves anything (matches handoff/v2/screens/session-page.md keyboard path). | v2/flows/answer-claude.md step 4, AC 3 |
| Product owner's call: sidebar helper line | The design's "Background helper: ‹n› working" in the sidebar conflicts with "invisible in daily use": opened Q-066, written as shown only while n > 0 (C-HLP-20). | v2/flows/background-helper.md, v2/copy.md, open-questions.md |

## 2026-11-19 · Juan's answers on the tray, closing and keys (TR-037, recorded from plan/v2/decisions.md, ADR-021, passed on by the main thread)

| Question | Answer | What it changed | Files |
| --- | --- | --- | --- |
| TQ-019 (tech lead's) | C: a tray icon like Orca's while the app runs, with an attention image when a session waits | New section 5 (tray icon, attention rule, tooltip, menu, Dock badge); notifications on macOS with the window closed (C-NOTE-4); sessions.md rule 20 | v2/flows/background-helper.md, v2/copy.md, v2/sessions.md, v2/README.md |
| TQ-022 (tech lead's) | B (Orca's default): Windows, closing the window quits the app; macOS, the app stays in the menu bar and the Dock | Section 1 rewritten as three ways out per platform; sessions.md rule 14; C-SET-7 says "running" | v2/flows/background-helper.md, v2/sessions.md, v2/copy.md |
| Q-062 | A: no one-time "Claude keeps working" notice | C-HLP-17 removed (ID not reused); section 1 and AC 9 changed; Banner row in changes-to-v1 | v2/flows/background-helper.md, v2/copy.md, v2/changes-to-v1.md, v2/README.md |
| Q-063 | B confirmed: Quit and stop Claude, with a confirm | Section 4a; confirm C-HLP-18 rewritten; Settings → Machine button; failure C-HLP-29 | v2/flows/background-helper.md, v2/copy.md, v2/changes-to-v1.md |
| DQ-012 (designer's) | Ctrl+] next area, Ctrl+[ previous area (Cmd on macOS), like Orca; replaces Ctrl+Shift+M | C-TERM-1 rewritten, C-TERM-4 and C-TERM-5 added; new "Moving between areas"; AC 8 and AC 13 to 16 | v2/copy.md, v2/screens/session-view.md |

Renumbering (designer's, 2026-11-19): v2 design questions DQ-006 → DQ-010, DQ-007 → DQ-011, DQ-008 → DQ-012, DQ-009 → DQ-013, because v1 had used DQ-006 to DQ-009. product/ references updated; the rows above in "Assumed answers" carry both numbers.

## 2026-11-19 · Assumed, pending Juan (designer's questions for TR-037; recorded by the product owner on the main thread's instruction)
**Not Juan's decisions.** Each equals the designer's recommendation; Orca's way is the other option.

| Question | Assumed | What it settles for now | Changed |
| --- | --- | --- | --- |
| DQ-014 tray status row | B: a disabled first row only when it has text ("‹n› waiting for you", "Claude finished", "‹n› Claude sessions working"). Orca: no status row. | C-HLP-24; menu order | v2/copy.md, v2/flows/background-helper.md section 5 |
| DQ-015 Quit and stop Claude with nothing running | A: no dialog, quits at once. Orca: always asks. | Section 4a; AC 17 | v2/flows/background-helper.md |
| DQ-016 areas for Ctrl+] / Ctrl+[ | A: chat view Header, Messages, Requests (only while a card waits), Message box; terminal view Header, Terminal; both wrap | "Moving between areas"; AC 13 | v2/screens/session-view.md |
| DQ-017 tray picture | A: the `>_` tile. Orca: reuse the app icon (none exists yet) | Section 5 | v2/flows/background-helper.md |

## 2026-11-19 · Change requests from the ux-designer (v2, TR-037)
Relayed by the main thread (`design/review/po-requests.md`). Not Juan's decisions.

| CR | Outcome and what changed | Files |
| --- | --- | --- |
| CR-V2-06 from ux-designer, accepted with changes | Strings kept as proposed with IDs C-HLP-21 to C-HLP-28. Changes: the waiting number (tooltip, menu row, Dock badge) is defined as Home's header count C-HOME-1, so the tray never disagrees with Home (the CR said "the set the Machine row and sidebar count", which also counts working sessions); the "working" row uses the C-HLP-2 count; the macOS app menu keeps the system's "Quit Command Center" (Apple HIG); the Settings button has no "…". Attention rule confirmed as drawn: finished turns set the dot until the window is shown and focused, and are not counted. | v2/copy.md, v2/flows/background-helper.md, v2/README.md |
| CR-V2-07 from ux-designer, accepted with changes | Confirm C-HLP-18 rewritten as proposed (title, body, "Stop and quit", focus on Cancel); entry points tray, app menu, Settings → Machine; no dialog when nothing runs (DQ-015 A, assumed). Added: the failure text gets an ID (C-HLP-29) and a rule (dialog stays, app does not quit); the body updates if the count changes while open; Cancel's focus return. | v2/copy.md, v2/flows/background-helper.md, v2/changes-to-v1.md |
| CR-V2-08 from ux-designer, accepted with changes | C-TERM-1 as proposed, with the macOS form spelled out. The long accessible name is split: name C-TERM-4 "Terminal input and output", instructions as the accessible description C-TERM-5 (macOS says "Command"), so the name stays short. Areas as proposed (DQ-016 A, assumed), plus: an area with nothing focusable is skipped (archived sessions), the keys do nothing under a dialog, Requests lands on the oldest card's heading as Respond does. | v2/copy.md, v2/screens/session-view.md |

## 2026-11-20 · TR-039 answered by the product owner (assumed, pending Juan)
**Superseded the same day by Juan's answers below (Q-067 D, Q-068 A, Q-069 C).** Kept for the record. **Not Juan's decisions.** The tech lead asked how the chat page shows queued messages a dead process never took (`plan/v2/requests.md` TR-039; T15.06 AC 10, T16.02 AC 6b). Each line below follows the product owner's recommendation and stays assumed until Juan answers.

| Question | Assumed | What it settles for now | Changed |
| --- | --- | --- | --- |
| Q-067 | A: Not sent messages stay above the message box, tag "Not sent", Send and Remove, a line C-CHAT-26 above them; never re-sent on their own | Replaces the tech lead's plan in T16.02 AC 6b (log item, no Remove, no action) | v2/screens/session-view.md, v2/copy.md, v2/README.md |
| Q-068 | A: kept until sent, removed or the app quits | No saving to disk | v2/screens/session-view.md |
| Q-069 | B: after Stop, an error or a usage limit, queued messages turn Not sent instead of going to Claude | Changes built T15.04 behaviour (`onTurnEnded` delivers the next queued message after any turn) | v2/screens/session-view.md, v2/sessions.md rule 13 |

## 2026-11-20 · Juan's answers on paused messages (TR-039, passed on by the main thread)

Confirmed by Juan; they replace the assumed rows above. Orca's queue (local copy `research/orca`) was read for the model; our copy style kept.

| Question | Answer | What it changed | Files |
| --- | --- | --- | --- |
| Q-067 | D (Orca's way): messages Claude never took stay queued, marked "Paused", each with Send, Edit and Remove, plus Resume to send them all in order | "Messages Claude never took" rewritten as "Paused messages": Paused tag, line with Resume, inline Edit (Enter saves, Escape cancels, one row at a time), failed-send caption, disabled reasons; ACs 17 to 33 rewritten. The button is named Remove, as on queued rows (C-CHAT-2), not Orca's "Delete" | v2/screens/session-view.md, v2/copy.md C-CHAT-24 to C-CHAT-30, v2/README.md |
| Q-068 | A: a paused message stays until Juan sends or removes it, or Command Center quits; same rule as the typed draft; nothing on disk | "How long they stay"; what "quits" means with the helper still running is opened as Q-072 | v2/screens/session-view.md, v2/sessions.md rule 16 |
| Q-069 | C (Orca's way): Stop or a failed send pauses the queue; the messages show "Paused" with Send on each and Resume sends them all in order; after Stop, an error or a usage limit Claude does not start on the next queued message by itself | Pause causes listed (Stop, error, usage limit, failed send, crash, archive); Resume order and re-pause; usage limit sends nothing at reset (C-CHAT-7 unchanged). Changes built T15.04 behaviour (`onTurnEnded`) and the tech lead's "Not sent" state (T15.06, T16.02 AC 6b) | v2/sessions.md rule 13, v2/screens/session-view.md, v2/copy.md C-CHAT-7 |

New questions from these answers, written with the recommendation (assumed, pending Juan): Q-070 B (a turn Juan starts does not lift the pause), Q-071 A (queued rows keep Remove only), Q-072 A (paused messages live as long as the background helper), Q-073 A (no Remove all).

## 2026-11-20 · Juan's answers Q-070 to Q-073 (paused and queued messages, passed on by the main thread)

Confirmed by Juan; they replace the assumed answers above (Q-070 B, Q-071 A, Q-072 A, Q-073 A). Three of the four are Orca's way (`research/orca`: `journal-queue-mail-eligibility.ts`, where an edit lease is a barrier in the queue; `queued-message-edit-leases.ts`, a 2-minute lease renewed while the editor is open).

| Question | Answer | What it changed | Files |
| --- | --- | --- | --- |
| Q-070 | A (Orca's way): any turn Juan starts (a message from the message box, Send on one paused message, Resume) lifts the pause; when that turn ends normally the rest go to Claude in order, one per turn | New "When the pause lifts": it lifts when Claude gets the message, not on the press; the other paused rows turn Queued at once, ahead of later messages; re-pause on Stop, error, limit or failed send; paused rows exist only while no turn runs, so Send never queues. C-CHAT-26 reworded ("goes after your next message"), C-CHAT-34 announcement added. ACs 17, 21, 22 rewritten. Terminal turns opened as Q-074 | v2/screens/session-view.md, v2/sessions.md rule 13, v2/copy.md |
| Q-071 | B (Orca's way): queued rows get Edit; the message is held while the edit box is open; Save puts it back in its place | New "Editing a queued message": the queue waits at the held message (later ones wait, earlier ones go), Save or Cancel lets it go at once; Stop while editing turns it Paused with the box open; Edit pressed too late (C-CHAT-33); one edit at a time across paused and queued rows; group name "Queued: …". C-CHAT-2, C-CHAT-28 changed. ACs 3, 35 to 38 (39 assumed). Leaving the page with the box open opened as Q-075 | v2/screens/session-view.md, v2/copy.md, v2/sessions.md rule 13 |
| Q-072 | A: paused messages live as long as the background helper; closing the window and Quit keep them | "Assumed" marks removed; the helper's idle exit waits while one exists. AC 33 confirmed and extended (Stop background helper, helper restart) | v2/screens/session-view.md, v2/sessions.md rule 16 |
| Q-073 | B (Orca's way): "Remove all" beside Resume, no confirm, no undo | Remove all after Resume on the paused line; removes paused rows only; disabled with C-CHAT-30 while a row is being edited, so an open edit is never thrown away; focus to the message box; C-CHAT-31 (name with count), C-CHAT-32 (announcement). AC 34 | v2/screens/session-view.md, v2/copy.md |

## 2026-11-20 · TR-040 from the tech lead (paused messages: archived projects, Stop and switch)

Product owner answers; both follow from Juan's answers, so neither needs Juan.

| Item | Answer | Reason | Files |
| --- | --- | --- | --- |
| 1. An archived project's paused messages and the helper's idle exit | Accepted A: they count; the helper does not exit on its own while an archived project holds paused messages | Q-072 A (Juan) says the idle exit waits while a paused message exists, with no exception; B would lose them without Juan doing anything, which Q-072 chose against. Stop background helper still ends them (Q-068 A) | v2/screens/session-view.md, v2/sessions.md rule 16 |
| 2. Stop and switch with queued messages | Accepted A: Stop and switch pauses them like Stop; they show Paused when Juan is back in the chat. The confirm gets an extra line C-SW-6 when messages are queued | It stops the turn, and Q-069 C (Juan) pauses the queue on Stop; C would be a send Juan did not press; B loses text Juan wrote. The earlier "switching to the terminal is not a pause" line was wrong for a switch that stops Claude and is corrected | v2/screens/session-view.md, v2/flows/switch-view.md, v2/copy.md |

New questions, written with the recommendation (assumed, pending Juan): Q-074 A (a turn typed in the terminal does not lift the pause), Q-075 A (the hold lapses within 2 minutes of the page closing, Orca's way).

## 2026-12-13 · Chat parity with Orca (v2)

| Item | Answer (Juan) | What it changed | Files |
| --- | --- | --- | --- |
| Chat parity | **Full parity**: Claude conversations have all the features of Orca's native chat and look pretty much the same (chosen over audit-first and look-only) | Reverses ADR-019's "kept lean" for the chat surface only; multi-agent, worktrees, remote, mobile, telemetry, update channels and localization stay out unless a chat feature depends on them | chat-parity/ (new) |
| How parity is built (relayed by the main thread) | Copy or adapt Orca's own components, hooks and behaviour (MIT, header `// Adapted from stablyai/orca (MIT), commit 521097c8, <path>`, notices file per ADR-019); follow Orca's look, layout, states and copy; requirements say "match Orca at ‹path›" plus deltas only | Every CP item is written that way | chat-parity/*.md |

New questions Q-076 to Q-089 (blocking: Q-076, Q-077, Q-078, Q-087; the rest written with the recommendation, assumed, pending Juan).

## 2026-12-13 · Juan's answers on chat parity (Q-076 to Q-089)

| Question | Answer (Juan) | What it changed | Files |
| --- | --- | --- | --- |
| Q-087 | A: hold the v2 release until all of chat parity and E21 are done | Every CP item is required for the v2 release; Must/Should/Could in chat-parity/ is build order only | chat-parity/README.md |
| Q-076 | A (Orca's way): Orca's store (zustand), a `window.api`-style bridge and Orca's transcript model come in wholesale, fed from our helper through one adapter | "Nothing reads Orca's store" removed; stack.md names what comes in | chat-parity/README.md, stack.md, transcript.md |
| Q-077 | C: the whole app moves to Orca's look | **Reverses** the CC design system as the source of the app's look (product owner source 3) and the redesign mockups as the reference for screens; product requirements keep behaviour, the look comes from Orca; ux-designer flagged; raised Q-090 | chat-parity/README.md, v2/changes-to-v1.md, v2/README.md |
| Q-078 | A: Tiptap 3 and Orca's editor | CP-39 to CP-45, CP-52, CP-67 unblocked | chat-parity/composer.md, queue-viewport-media.md |
| Q-079 | B (Orca's way): Full access in the permission picker | **Reverses TQ-016 A** (2026-11-18: never "skip all permissions"); raised Q-093 | chat-parity/composer.md, v2/README.md, v2/sessions.md rule 26 |
| Q-080 | A: a fork or side chat is its own session (project session without a task, or general conversation), with Orca's "Fork ·" mark | sessions.md rule 1 unchanged | chat-parity/transcript.md, composer.md |
| Q-081 | C (Orca's way): Git snapshots per turn and Orca's Git messages | **Reverses** ADR-019 "not taken: checkpointing" and the "no Git details on project surfaces" rule, for Rewind only; raised Q-092 | chat-parity/transcript.md, v2/changes-to-v1.md |
| Q-082 | B (Orca's way): auto-continue at the reset, on by default, "Don't continue at ‹time›", a setting | **Reverses** "Command Center never sends at a time of its own choosing" (session-view.md, written from Q-069 C); C-CHAT-7's "It doesn't retry on its own" no longer holds | chat-parity/usage-mcp-session.md, v2/screens/session-view.md, v2/copy.md |
| Q-083 | B (Orca's way): Switch account by hand moves one session and copies its conversation to the new account's home | **Reverses TQ-029 A** (account fixed at creation) for that action; ADR-022 §4 needs the tech lead's amendment | chat-parity/usage-mcp-session.md |
| Q-089 | A: Orca's words for new things, settled words stay | C-CHAT-3, C-CHAT-14, C-CHAT-22, C-CHAT-7 and v1 activity wording stay where they exist | chat-parity/*.md |
| Q-084 | A (Orca's way): images and inert HTML frame | **Reverses** the build choice in `ChatItems.tsx` (images not fetched, raw HTML as text); not a Juan decision before | chat-parity/transcript.md |
| Q-088 | A: the task follows `/clear` and `/resume` in the chat too | sessions.md rule 2 covers both views | chat-parity/transcript.md, usage-mcp-session.md |
| Q-085 | A (Orca's way): copy Orca's speech back end and mic | CP-46 in scope; raised Q-091 | chat-parity/composer.md |
| Q-086 | A: "To-dos" | CP-18 | chat-parity/transcript.md |

New questions: Q-090 and Q-092 (blocking), Q-091 and Q-093 (written with the recommendation, assumed, pending Juan).

## 2026-12-13 · Juan's answers Q-090 to Q-093 (chat parity)

| Question | Answer (Juan) | What it changed | Files |
| --- | --- | --- | --- |
| Q-090 | A: keep our layouts and behaviour; every screen redrawn with Orca's components, tokens, icons and type | Q-077 C is a look change only: no screen requirement, layout or navigation reopens; the designer maps screens Orca lacks onto Orca's components | chat-parity/README.md, v2/changes-to-v1.md |
| Q-091 | A (Orca's way): both speech sources, local by default | "Assumed" removed | chat-parity/composer.md CP-46 |
| Q-092 | A (Orca's way): rewind snapshots as hidden refs in the project's Git repository, named for Command Center, Orca's clean-up | First time Command Center writes into a project's repository (hidden refs only; never commits, branches, the index or the working tree outside a rewind Juan confirms). Without Git or a Git folder, only the chat rewinds | chat-parity/transcript.md CP-10, v2/changes-to-v1.md |
| Q-093 | A: Full access only in the chat's permission picker, per session | Not in More options, not a project default | chat-parity/composer.md CP-48, v2/sessions.md rule 26, v2/README.md |

No new questions.
