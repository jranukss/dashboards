# Open questions

Every gray area found while writing the requirements. One decision per question. **[blocking]** means the requirement cannot be finished without the answer; **[non-blocking]** means the requirement was written with the recommendation and is marked "assumed, pending Q-###".

Answered questions stay here with their answer; the decision is also recorded in `decisions.md`.

Q-001 to Q-053 are answered. Open: Q-054 (2026-11-08), Q-055 to Q-066 (v2, raised from TR-035 to TR-037, 2026-11-18 and 2026-11-19) and Q-074 to Q-075 (v2, paused and queued messages, 2026-11-20). Q-062, Q-063 and Q-067 to Q-073 are answered.

---

## Blocking (all answered 2026-10-17)

### Q-001 · Does the "Run task with Claude" button and its dialog stay? [blocking]
- Affects: screens/home.md, screens/project-board.md, screens/project-context.md, screens/dialogs.md, flows/start-task-with-claude.md, components/organisms/PageHeader.md, components/organisms/Dialog.md
- Why it matters: R-CL-1 says starting Claude is one click with "no dialog", with branch, worktree, pull request and background "behind More options". The redesign still puts a "Run task with Claude" button in the Home and project headers that opens a dialog with a task picker, an optional prompt and "Runs in" (desktop or background). Its description even says "The task moves to In progress", which R-CL-1 no longer describes. Two engineers would build two different products.
- Options:
  A. Remove the header button. Start in Claude is on cards and in the drawer only. The dialog survives only as **More options** from the drawer, opened for that one task (no task picker).
  B. Keep the header button; it opens the dialog with the task picker, and the dialog is also More options from the drawer.
  C. Keep the header button, but it only opens a task picker; choosing a task starts it one-click with the defaults.
- Recommendation: A. It keeps one way to start (the card's one next action), frees a header slot, and the dialog is still there for the rare background run.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-002 · Are task-level branch, worktree and pull request options in v1? [blocking]
- Affects: screens/dialogs.md (Run task with Claude), screens/task-drawer.md, flows/start-task-with-claude.md, REQUIREMENTS.md R-CL-7, R-GIT-1 to R-GIT-6, R-TASK-5(f)
- Why it matters: REQUIREMENTS marks R-CL-7 and all of R-GIT as MUST, and R-CL-1 puts them behind More options. The project memory (2026-10-17) says "task-level branch/PR features were not yet decided"; the design system says never show branches, remotes or pull requests on project surfaces; the redesign's run dialog has no branch or pull request controls and Home lost its Pull requests card.
- Options:
  A. Not in v1. Claude runs in the project folder as it is. R-CL-7, R-GIT-* and R-TASK-5(f) move to LATER.
  B. In v1, only inside the drawer's More options (branch, worktree, open a pull request), never on project surfaces.
  C. In v1, only "work on a new branch" (no worktree, no pull request).
- Recommendation: A. It matches "a project is just its shared folder", the redesign, and removes the largest unbuilt area.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-003 · What do Respond and Reply do for a session running in the Claude desktop app? [blocking]
- Affects: components/molecules/TaskCard.md, components/organisms/AttentionPanel.md, screens/task-drawer.md, screens/home.md, flows/answer-claude.md, components/molecules/Toast.md
- Why it matters: R-CL-30 and R-CL-32 say a desktop session is answered in the desktop app, and the app must never run a second Claude process on it. The redesigned drawer shows a "Quick reply" box ("It goes to this same session") on a task that "started in the Claude desktop app", and every Waiting item on Home has both **Reply** and **Open in Claude**, which do the same thing for a desktop session.
- Options:
  A. Follow R-CL-30/32: for desktop sessions, Respond opens the desktop app at that conversation and the drawer shows no reply box; the reply box appears only for background sessions while Claude waits. Home items show one button, Respond.
  B. Allow replying to desktop sessions from the dashboard with `claude -p --resume` (breaks R-CL-32; the desktop app and the dashboard can fork the conversation).
  C. Always show the reply box, disabled with "Answer this one in the Claude desktop app" for desktop sessions.
- Recommendation: A. It is the only option that cannot corrupt a conversation, and it keeps one action per item.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-004 · When Juan drags a task that has a Claude conversation, which status wins: his move or the detected one? [blocking]
- Affects: components/organisms/Board.md, components/organisms/BoardColumn.md, components/molecules/TaskCard.md, flows/move-task.md, screens/project-board.md
- Why it matters: the board says "tasks with a Claude conversation move on their own" (R-CL-22), and every card can be dragged anywhere (hard requirement). Only Done is defined (R-CL-26: Done keeps the link; moving out resumes following). If Juan drags a finished task from In review back to Pending, the next 3-second poll would put it straight back.
- Options:
  A. A manual move sticks until Claude's session shows new activity; then detection takes over again.
  B. Linked tasks can only be dragged to Done (and back out); other drops snap back with "Claude sets this status".
  C. A manual move always wins and the task stops following the session until Juan chooses "Follow again" in the drawer.
- Recommendation: A. Juan stays in control, nothing snaps back, and live work still shows when it happens.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-005 · How are Done tasks counted and shown over time? [blocking]
- Affects: components/molecules/StatTile.md, components/molecules/StatusBar.md, components/organisms/ProjectCard.md, components/organisms/Board.md, components/organisms/BoardColumn.md, screens/home.md, screens/project-board.md, screens/general-tasks.md
- Why it matters: Done grows forever. The Home "Done" tile, project status bars and the Done lane will be dominated by old work within weeks, and a lane with hundreds of cards breaks R-Q-4 (500 tasks).
- Options:
  A. Count and show every Done task, ever.
  B. Count and show tasks done in the last 7 days; the Done lane ends with "Show older (N)".
  C. Count and show tasks done in the current weekly cycle (Wednesday to Tuesday), matching Weekly sync notes.
- Recommendation: B. A rolling week is easy to understand, keeps counts meaningful, and older work is one click away.
- Status: answered 2026-10-17: B (see decisions.md)

### Q-006 · What happens to a project's tasks when the project is deleted? [blocking]
- Affects: screens/project-context.md, flows/delete-project.md, screens/dialogs.md
- Why it matters: R-PROJ-7 says Delete "removes from Command Center only; never touches the folder", but says nothing about the project's tasks and their linked conversations. The redesign shows a Delete project button with no confirmation.
- Options:
  A. Delete the tasks too, after a confirmation dialog that names how many tasks go; an Undo toast for 10 seconds.
  B. Move the project's tasks to General tasks, then delete the project.
  C. Allow Delete only when the project has no tasks; otherwise offer Archive.
- Recommendation: A. It is what "delete" means, the confirmation states the cost, and Undo covers a slip.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-007 · Where does Settings live? [blocking]
- Affects: components/organisms/Sidebar.md, a new screens/settings.md (not designed), REQUIREMENTS.md R-OS-5, R-OS-31, R-CL-40, R-NB-1
- Why it matters: REQUIREMENTS needs a Settings page (Machine paths, terminal choice, desktop or terminal for Open in Claude, notebook model, background permission mode). The redesign has no Settings screen and no way to reach one.
- Options:
  A. A "Settings" item at the bottom of the sidebar, next to the connection status lines (which also link to Settings → Machine).
  B. A gear button beside "Command Center" at the top of the sidebar.
  C. Only through the command bar ("open settings").
- Recommendation: A. The status lines already describe the machine, so they are the natural door, and it adds nothing to page headers.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-008 · What happens to a Claude session that is running in the desktop app when its project is archived? [blocking]
- Affects: flows/archive-and-unarchive.md, screens/archived-project.md, screens/dialogs.md, components/organisms/Banner.md
- Why it matters: SPEC (lines 78-79) and the redesign's banner say sessions are "paused". Command Center can stop a background run it started, but it cannot pause a conversation that lives in the Claude desktop app (R-CL-32). The banner would then be untrue.
- Options:
  A. Stop background runs (session kept for resume); leave desktop sessions running in the desktop app. The dialog and banner say exactly which is which ("1 background run stops; 1 conversation keeps running in the Claude desktop app").
  B. Do not allow archiving while any task is In progress; ask Juan to wait or stop the run first.
  C. Archive anyway and stop following every session; say "Command Center stops following its Claude sessions".
- Recommendation: A. Honest copy, no blocked action, and nothing is lost.
- Status: answered 2026-10-17: A (see decisions.md)

---

## Non-blocking

### Q-009 · Which groups does the Due dates page use? [non-blocking]
- Affects: screens/due-dates.md, components/molecules/DueRow.md
- Why it matters: SPEC (line 141-142) and R-TASK-6 say Overdue, Today, Tomorrow, Next 7 days, Later, No due date. The redesign shows Overdue, "Today and this week", Later, No due date. The DueRow guideline says Overdue, Today, This week, Later.
- Options:
  A. SPEC groups: Overdue, Today, Tomorrow, Next 7 days, Later, No due date (collapsed).
  B. Redesign groups: Overdue, Today and this week, Later, No due date (collapsed).
  C. Overdue, Today, This week (to Sunday), Later, No due date.
- Recommendation: A. It is the documented requirement and splits the near term finely enough to plan a day.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-010 · What does the Due dates count in the sidebar show? [non-blocking]
- Affects: components/organisms/Sidebar.md, components/molecules/NavItem.md, screens/due-dates.md
- Why it matters: SPEC line 143 says the badge counts tasks due today or overdue. The redesign shows "1 later".
- Options:
  A. The number of open tasks due today or overdue; hidden when zero; red when anything is overdue.
  B. A short note of the nearest thing ("1 later", "2 today").
  C. The number of open tasks with any due date.
- Recommendation: A. A number that only appears when something is due today is a real signal.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-011 · What does the Due dates filter offer? [non-blocking]
- Affects: screens/due-dates.md
- Why it matters: SPEC says "a project filter"; the redesign offers All tasks, Project tasks, General tasks.
- Options:
  A. All tasks, General tasks, then each active project by name.
  B. All tasks, Project tasks, General tasks (redesign).
  C. Only per project (SPEC).
- Recommendation: A. It covers both needs in one Select.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-012 · Which priority levels exist? [non-blocking]
- Affects: components/molecules/Segmented.md, components/molecules/TaskCard.md, screens/dialogs.md, screens/task-drawer.md, flows/add-task.md
- Why it matters: the design system and every mockup use None, Medium, High. The TaskCard API and the prototype data (`types.ts`) also have Low, and saved tasks may already be Low.
- Options:
  A. None, Low, Medium, High (four segments, the most Segmented allows).
  B. None, Medium, High; saved Low tasks become None on load.
  C. None, Medium, High; saved Low tasks become Medium on load.
- Recommendation: A. No data is lost and it still fits the control.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-013 · How do edits save in the task drawer and the Context tab? [non-blocking]
- Affects: screens/task-drawer.md, screens/project-context.md, components/atoms/TextInput.md, components/atoms/TextArea.md
- Why it matters: the redesign shows the drawer's Details and the Context tab's Name as always-editable fields with no Save button. The prototype uses a pen button with Save and Cancel. CLAUDE.md has an explicit Save (SPEC, settled).
- Options:
  A. Fields are always editable and save when they lose focus (or after 1 second without typing), with no toast; Escape reverts the field.
  B. A pen button turns on editing; Save and Cancel buttons.
  C. Always editable, with one Save button for the section.
- Recommendation: A. It matches the redesign and is the least work for daily edits; CLAUDE.md keeps its explicit Save because it is a file.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-014 · Can the tasks of an archived project be opened? [non-blocking]
- Affects: screens/archived-project.md, screens/task-drawer.md, components/molecules/TaskCard.md
- Why it matters: archived boards are read-only and cards lose their actions, but nothing says whether clicking a card opens anything.
- Options:
  A. Clicking opens the drawer read-only: everything visible (details, conversation, history), nothing editable, no Start, Respond or Delete.
  B. Cards are not clickable while archived.
- Recommendation: A. Looking back at what Claude did is the main reason to open an archived project.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-015 · Should the Archive confirmation warn about tasks due soon? [non-blocking]
- Affects: screens/dialogs.md, flows/archive-and-unarchive.md
- Why it matters: archived projects leave Due dates. A task due tomorrow disappears silently.
- Options:
  A. Add a line to the confirmation: "2 tasks are due in the next 7 days and leave Due dates".
  B. Keep the confirmation as designed (open tasks and sessions only).
- Recommendation: A. One line removes the risk of missing a deadline without changing the rule.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-016 · How is a task deleted? [non-blocking]
- Affects: screens/task-drawer.md, screens/dialogs.md (toast list)
- Why it matters: the redesign shows a Delete button in the drawer footer and nothing else. The prototype asks "Delete task?" inline and has no Undo. The design system says toasts carry Undo.
- Options:
  A. Delete at once, close the drawer, toast "Deleted ‹title›" with Undo for 10 seconds.
  B. Inline confirmation ("Delete task? Delete / Keep"), no Undo.
  C. Both a confirmation and Undo.
- Recommendation: A. Same pattern as notes and archiving, one click less, and still recoverable.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-017 · How is light or dark theme chosen? [non-blocking]
- Affects: components/templates/AppShell.md, every screen
- Why it matters: both themes are designed, but nothing says how Juan switches.
- Options:
  A. Follow the Windows setting automatically; no control in the app.
  B. Follow Windows by default, with Light / Dark / System in Settings.
  C. A toggle in the sidebar.
- Recommendation: B. Zero setup, and an override when he wants one.
- Status: answered 2026-10-17: B (see decisions.md)

### Q-018 · How much does a narrow window or phone width matter in v1? [non-blocking]
- Affects: components/templates/AppShell.md, components/organisms/Sidebar.md, every screen
- Why it matters: the app binds to 127.0.0.1 only (R-RUN-2) and other devices are LATER (R-OS-70), so a phone cannot reach it in v1. The design system still defines phone padding, and AppShell "stacks on a phone", which would put the full sidebar above every page.
- Options:
  A. Support narrow desktop windows down to 360px: the sidebar collapses behind a menu button; no phone-specific work.
  B. Desktop widths only (1024px and up) in v1.
  C. Full phone layout now, ready for R-OS-70.
- Recommendation: A. Cheap with the design system's layout, useful when the window is snapped to a third of the screen.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-019 · What does the command bar show while Claude is reading the command, and if Claude is unavailable? [non-blocking]
- Affects: screens/dialogs.md (Command bar), flows/command-bar.md, components/molecules/CommandTrigger.md
- Why it matters: R-CMD-1 sends plain English to `claude -p`, which takes seconds (5-10 s measured for other calls). The redesign shows only the finished "Claude understood" state.
- Options:
  A. Show "Reading…" with the typed text; Enter is disabled until the preview appears; if Claude fails or takes over 20 s, show "Couldn't read that. Edit in form" which opens Add task prefilled.
  B. Parse locally first for an instant preview, then let Claude correct it.
  C. Execute without a preview once Claude answers.
- Recommendation: A. Honest about the wait, never acts on a guess, and always has a way forward.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-020 · Which commands does the command bar understand in v1? [non-blocking]
- Affects: flows/command-bar.md, screens/dialogs.md
- Why it matters: R-CMD-1 lists add task, start Claude, note, open project. SPEC adds "talk to Claude about …" and "sync: …". The prototype also moves tasks ("move X to done").
- Options:
  A. Add task, start in Claude, note / sync (to the Weekly sync assistant), talk to Claude about (general task + conversation), open a page or project, move a task to a status.
  B. Only the four in R-CMD-1.
- Recommendation: A. Everything already works in the prototype, and each one maps to an existing action.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-021 · Does Home keep the "Claude is working on" panel? [non-blocking]
- Affects: screens/home.md, design system (no component exists for it)
- Why it matters: the redesign adds a side panel listing running sessions. It is custom markup, not one of the 38 components, and it partly repeats the In progress tile.
- Options:
  A. Keep it; the design system adds an organism for it (live rows that open the task).
  B. Drop it; the In progress tile and the boards cover it.
- Recommendation: A. It answers "what is Claude doing right now" from Home, which nothing else does.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-022 · Does a general task move columns on its own when Juan talks to Claude about it? [non-blocking]
- Affects: screens/general-tasks.md, flows/general-task-conversation.md, components/molecules/TaskCard.md
- Why it matters: SPEC says general tasks are moved by hand. The redesign shows a general task in In progress with a live line "Talking it through with Claude · 2 min", and Home lists it as "running 2 min", although a reply takes about 5 seconds.
- Options:
  A. No automatic moves for general tasks. The live line shows only while Claude is writing a reply ("Claude is replying…").
  B. Starting a conversation moves a Pending general task to In progress once; nothing else is automatic.
- Recommendation: A. It matches SPEC and avoids a live dot that never ends.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-023 · Which action does a card show when it is Done, or is a general task with no conversation? [non-blocking]
- Affects: components/molecules/TaskCard.md
- Why it matters: "A card shows exactly one next action" is settled for project tasks, but a Done task with no conversation has nothing sensible to show, and the redesign's general task card shows no button.
- Options:
  A. Done cards show Open conversation if there is one, otherwise no button. General tasks show Open conversation if there is one, otherwise no button (Talk to Claude about this lives in the drawer).
  B. Done project cards still show Start in Claude; general cards show "Talk to Claude".
- Recommendation: A. Starting Claude on finished work is not a next action; the mockup already shows a general card with no button.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-024 · How long before a desktop launch that never started counts as not started? [non-blocking]
- Affects: flows/start-task-with-claude.md, components/molecules/TaskCard.md
- Why it matters: R-CL-5 says 15 minutes and REQUIREMENTS lists it as open decision 6 ("15 minutes is a guess; confirm").
- Options:
  A. 15 minutes.
  B. 5 minutes.
  C. Never time out; the card offers "Not started? Try again" after 2 minutes.
- Recommendation: C. Juan may leave the desktop app open for a while; a quiet Try again after 2 minutes helps without throwing the task back.
- Status: answered 2026-10-17: C (see decisions.md)

### Q-025 · How do toasts queue and how long do they stay? [non-blocking]
- Affects: components/molecules/Toast.md, flows/answer-claude.md
- Why it matters: the design system says one toast at a time; the prototype stacks them (3.5 s, 6 s with an action). WCAG 2.2.1 needs time limits to be adjustable or long enough.
- Options:
  A. One at a time, newest replaces the queue head after it ends; 5 s plain, 10 s with an action; hovering or focusing pauses; "Claude needs an answer" stays until dismissed or answered.
  B. Stack up to three, same timings.
- Recommendation: A. Matches the design system and never hides a question from Claude.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-026 · Does the agenda show a meeting that has started but not ended? [non-blocking]
- Affects: components/organisms/AgendaPanel.md, components/molecules/MeetingRow.md, screens/home.md
- Why it matters: "rest of today" could drop a meeting the moment it starts, which is exactly when Juan needs the Join link.
- Options:
  A. Show it as the callout with "Now" and Join until it ends; the next one follows as a plain row.
  B. Show only meetings that have not started.
- Recommendation: A.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-027 · In what order are projects listed in the sidebar and on Home? [non-blocking]
- Affects: components/organisms/Sidebar.md, screens/home.md, components/organisms/ProjectCard.md
- Why it matters: projects are imported from every folder Claude has worked in (R-PROJ-1), so the list can be long and the mockup order follows no rule.
- Options:
  A. Alphabetical, ignoring case.
  B. Most recent activity first.
  C. Manual order by drag in the sidebar.
- Recommendation: A. A stable order builds muscle memory; Home's Waiting panel already surfaces what is active.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-028 · What does a project card say when the project has no open tasks? [non-blocking]
- Affects: components/organisms/ProjectCard.md
- Why it matters: the component prints "All done" whenever nothing is open, including for a project that never had a task (most imported projects).
- Options:
  A. "No tasks yet" when it has never had one; "All done" when every task is Done.
  B. "No open tasks" in both cases.
- Recommendation: A.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-029 · Which key sends a message: Enter or Ctrl+Enter? [non-blocking]
- Affects: components/organisms/ChatPanel.md, screens/task-drawer.md, screens/weekly-sync-notes.md, components/atoms/Kbd.md
- Why it matters: the Weekly sync assistant says "Enter sends"; the drawer's reply box says "Ctrl+Enter sends".
- Options:
  A. Enter sends and Shift+Enter adds a line in every composer.
  B. Ctrl+Enter sends everywhere; Enter adds a line.
  C. Keep both: chat-style panels Enter, the drawer reply box Ctrl+Enter.
- Recommendation: A. One rule, and the replies are short.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-030 · What can happen when a project's folder is changed? [non-blocking]
- Affects: screens/project-context.md, flows/add-project.md
- Why it matters: Claude sessions are tied to the folder they ran in (`claude --resume` only finds them there, R-OS-34). Changing the folder under a running or linked session can break Open in Claude and Respond.
- Options:
  A. Allowed only when no task is In progress or Waiting; linked conversations keep their original folder for resuming; refused if another project already uses the folder.
  B. Always allowed; linked conversations are resumed in the new folder.
- Recommendation: A.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-031 · Where do "Link a session" and "Sessions not linked to a task" appear? [non-blocking]
- Affects: screens/task-drawer.md, screens/project-context.md, REQUIREMENTS.md R-CL-13, R-CL-14, R-CL-15
- Why it matters: R-CL-13/14 are MUST and R-CL-15 is SHOULD, but none of them appear in the redesign.
- Options:
  A. Drawer: under Start in Claude, "Link an existing session" (list of the project's recent sessions); Unlink in the session section. Context tab: a "Claude sessions not linked to a task" card with "Make a task from this".
  B. Only Link and Unlink in the drawer in v1; R-CL-15 moves to LATER.
- Recommendation: A. Juan often starts work in Claude first, so the unlinked list is how that work reaches the board.
- Status: answered 2026-10-17: "Forget this", confirmed as: drop the feature for v1; LATER (see decisions.md)

### Q-032 · Is "Mark viewed" kept for questions from Claude? [non-blocking]
- Affects: components/organisms/AttentionPanel.md, screens/task-drawer.md
- Why it matters: the prototype lets Juan mark a question as viewed so it stops pulsing while staying in Waiting. The redesign drops it.
- Options:
  A. Drop it: a question stays loud until it is answered.
  B. Keep it: viewed questions stop pulsing and move below unviewed ones.
- Recommendation: A. "Loud on purpose" only works if the loud thing is still unanswered.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-033 · Which project does Add task pick by default? [non-blocking]
- Affects: screens/dialogs.md, flows/add-task.md
- Why it matters: from a project page or General tasks the answer is obvious; from Home, Due dates or the Weekly sync page it is not (the mockup shows Dashboards, the prototype picks the first project).
- Options:
  A. The last project used in Add task.
  B. No project (general task).
  C. The first project in the list.
- Recommendation: A. It is usually right, and visible before saving.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-034 · How is a due date entered in Add task and the drawer? [non-blocking]
- Affects: screens/dialogs.md, screens/task-drawer.md, flows/add-task.md
- Why it matters: the redesign's Due field is a text box with the placeholder "Fri, Oct 23", which suggests typing a date in words. The prototype uses a date picker.
- Options:
  A. A date picker (native date input), plus "Clear".
  B. A text box that understands "Friday", "next week", "Oct 23", with the resolved date shown under it.
  C. Both: the text box with a calendar button.
- Recommendation: A. Reliable and keyboard accessible; plain-English dates already work in the command bar.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-035 · Which colour does an imported project get? [non-blocking]
- Affects: flows/add-project.md, components/atoms/ColorDot.md, components/organisms/Sidebar.md
- Why it matters: projects arrive on their own (R-PROJ-1) and there are six colours; the mockup already repeats cobalt and green.
- Options:
  A. The least-used colour among active projects at import time.
  B. Cycle through the six in import order.
  C. Always cobalt until Juan changes it.
- Recommendation: A. Neighbours differ as much as six colours allow.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-036 · One name for answering Claude: Respond or Reply? [non-blocking]
- Affects: components/molecules/TaskCard.md, components/organisms/AttentionPanel.md, components/molecules/Toast.md, screens/task-drawer.md
- Why it matters: the card says Respond, Home's Waiting panel and the toast say Reply, the drawer says Quick reply and Send reply.
- Options:
  A. "Respond" on every button that takes Juan to answer; "Send reply" only on the send button of a reply box.
  B. "Reply" everywhere.
- Recommendation: A. Respond is already the settled card action.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-037 · Can a task change project, and what happens to its Claude session and status? [non-blocking]
- Affects: screens/task-drawer.md, components/organisms/Board.md
- Why it matters: the redesigned drawer offers a Project select on every task, including one with a Claude session that is tied to its project's folder (`claude --resume` only finds a session from the folder it ran in, R-OS-34). SPEC only covers moving a general task into a project. General tasks also have no Waiting for you or In review lane.
- Options:
  A. Project can change while the task has no session in a project folder; with one, the select is disabled ("Linked to a Claude session in ‹folder›"). Moving to General maps Waiting for you and In review to In progress.
  B. Only general tasks can change project (the prototype); project tasks show their project as text.
  C. Always allowed; the session link is dropped when the folder changes.
- Recommendation: A. It allows the common fixes (wrong project picked) and never breaks a conversation.
- Status: answered 2026-10-17: A (see decisions.md)

---

## Opened by the 2026-10-17 answers

### Q-038 · After unarchiving, where do the background runs that archiving stopped go? [non-blocking]
- Affects: flows/archive-and-unarchive.md, screens/archived-project.md, components/molecules/TaskCard.md
- Why it matters: Q-008 decided that archiving stops background runs and keeps their session. Nothing says what those tasks look like when the project comes back, or whether Claude continues by itself.
- Options:
  A. They show in Waiting for you with "Stopped when the project was archived. Respond to continue."; Respond opens the reply box and resumes the same session.
  B. They go back to Pending with "Start again", starting a new session.
  C. They resume automatically on unarchive.
- Recommendation: A. Nothing restarts behind Juan's back, the conversation is kept, and the card's one action (Respond) already does the job.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-039 · While a project is archived, does the board keep following its desktop conversations? [non-blocking]
- Affects: screens/archived-project.md, flows/archive-and-unarchive.md, components/organisms/Board.md
- Why it matters: Q-008 leaves desktop conversations running in the Claude desktop app. The archived board is read-only and hidden from Home, but its cards could still change status as Claude works.
- Options:
  A. Keep following: card statuses on the read-only board stay accurate, but no toast, notification or Home count is ever raised for an archived project.
  B. Stop following: the board is frozen as it was when archived and catches up on unarchive.
- Recommendation: A. The archived board then never shows something false, and the archive rule (hidden from Home and Waiting for you) still holds.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-040 · Where is a project's background permission mode set? [non-blocking]
- Affects: screens/settings.md, screens/project-context.md, screens/dialogs.md (More options), REQUIREMENTS.md R-CL-40
- Why it matters: R-CL-40 says background runs use a permission mode "chosen per project", and the More options dialog must show which mode will be used. No screen has the control.
- Options:
  A. A default in Settings → Claude, plus a per-project override on the Context tab ("Background runs").
  B. Only a list of projects with their mode in Settings.
  C. Only one global mode in v1.
- Recommendation: A. The default is set once, and the exception sits with the project it belongs to.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-041 · Which permission modes can background runs use? [non-blocking]
- Affects: screens/settings.md, screens/project-context.md, screens/dialogs.md, REQUIREMENTS.md open decision 2
- Why it matters: REQUIREMENTS open decision 2 is unanswered. With `acceptEdits` only, Claude can edit files but cannot run tests or commands in the background.
- Options:
  A. `acceptEdits` only.
  B. `acceptEdits` by default, `auto` as an opt-in per project, with a warning that Claude can then run commands in that folder.
- Recommendation: B, as REQUIREMENTS recommends: safe by default, useful where Juan trusts it.
- Status: answered 2026-10-17: B (see decisions.md)

### Q-042 · Does Command Center install Claude Code hooks for instant updates? [non-blocking]
- Affects: screens/settings.md, REQUIREMENTS.md R-CL-27 and open decision 1
- Why it matters: hooks make status updates instant and session linking exact, but they live in Claude Code's global settings (`~/.claude/settings.json`) and run for every session on the machine. Installing them also conflicts with R-DATA-2 ("never write to Claude's files"), so choosing A or B means R-DATA-2 gets one written exception. Settings is where this would be switched on.
- Options:
  A. Off by default; a Settings switch "Instant updates with Claude Code hooks" installs and removes them; polling stays as the fallback.
  B. Installed automatically on first run.
  C. Not in v1; polling only.
- Recommendation: A, as REQUIREMENTS recommends.
- Status: answered 2026-10-17: B, not the recommendation (see decisions.md)

---

## Opened by the second round of answers (2026-10-17)

### Q-043 · How does Juan give up on a desktop launch he never sent? [non-blocking]
- Affects: flows/start-task-with-claude.md, components/molecules/TaskCard.md, screens/task-drawer.md
- Why it matters: Q-024 removed the timeout, so a launch Juan abandons keeps the card In progress with "Not started yet?" forever, and a later session in the same folder could still be linked to it (R-CL-11 links the first new session after the launch).
- Options:
  A. Moving the card out of In progress (drag or Move to) cancels the pending launch: no session will be linked to it later, and the card shows Start in Claude again.
  B. A small "Cancel" link next to Try again in the drawer (the card keeps its one action).
  C. Both.
- Recommendation: A. It uses the move Juan would make anyway and adds no control.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-044 · After Juan removes the Claude Code hooks, do they come back on the next start? [non-blocking]
- Affects: flows/install-claude-hooks.md, screens/settings.md
- Why it matters: Q-042 installs hooks automatically on first run. If "first run" is read loosely (any start without hooks), removing them in Settings would be undone at the next start.
- Options:
  A. No. Removal is remembered; only Install hooks in Settings adds them again.
  B. Yes. Command Center reinstalls them on every start if they are missing.
- Recommendation: A. Juan's explicit removal should win over an automatic default.
- Status: answered 2026-10-17: A (see decisions.md)

### Q-045 · Can the default permission mode in Settings be "Allow commands"? [non-blocking]
- Affects: screens/settings.md, screens/project-context.md
- Why it matters: Q-040 puts a default in Settings plus a per-project override; Q-041 says `auto` is an opt-in per project. Together they leave open whether the global default itself can be `auto`.
- Options:
  A. No. The default is always Accept edits; Allow commands is turned on project by project. Settings lists those projects.
  B. Yes, with the same warning; projects can still override either way.
- Recommendation: A. It keeps Q-041's "opt-in per project" literal, and a global `auto` would reach projects Juan never looked at.
- Status: answered 2026-10-17: A (see decisions.md)

---

## Raised from ux-designer change requests (2026-10-19)

### Q-046 · How does the "Claude needs an answer" toast share the one-at-a-time queue? [blocking]
- Affects: components/molecules/Toast.md, flows/answer-claude.md, screens/dialogs.md
- Why it matters: Q-025 shows one toast at a time and keeps "Claude needs an answer" until it is handled. While it shows, every other toast waits behind it with no end, so Undo toasts (Deleted task, Deleted project) can expire unseen, and three questions make three persistent toasts in a row. Raised by the ux-designer (F-051, CR-005).
- Options:
  A. The question toast steps aside while a short toast plays, then comes back. Several questions merge into one toast, "Claude needs answers in 3 tasks", whose Respond opens Home's Waiting for you. Undo is never lost; one more rule to build.
  B. Keep Q-025 as written, but a queued toast starts its timer only when it shows. Nothing expires unseen, but Undo can wait behind a question indefinitely.
  C. Question toasts stop being persistent: 10 s like other toasts with an action; the Waiting panel, header count and Windows notification carry the question afterwards. Simplest; a question can be missed if Juan is away from Home.
- Recommendation: A, because it keeps both Undo and the question visible, and merging stops a pile of persistent toasts.
- Status: answered 2026-10-19: A (see decisions.md)

### Q-047 · Do toasts with an action (Undo, View, Open) still disappear after 10 seconds? [blocking]
- Affects: components/molecules/Toast.md, screens/task-drawer.md (Q-016), flows/delete-project.md (Q-006), screens/dialogs.md
- Why it matters: Delete task (no confirmation, Q-016) and Delete project (Q-006) can be undone only from a 10-second toast. Pausing on hover or focus helps a mouse user, but a keyboard or screen-reader user has to reach the toast in time. WCAG 2.2.1 (Timing adjustable) needs a time limit that can be turned off or extended. Raised by the ux-designer (F-052, CR-006).
- Options:
  A. Toasts with an action stay until Juan closes them or the next toast replaces them; toasts without an action keep 5 s. Ctrl+Z runs Undo while an Undo toast shows. Meets 2.2.1; toasts may linger.
  B. Keep 10 s, and add Ctrl+Z for Undo during those 10 s. Short-lived toasts; still a fixed limit, so 2.2.1 is doubtful.
  C. Keep 10 s, and add a "Recently deleted" list where deleted tasks and projects can be restored for 7 days. Meets 2.2.1 by removing the time pressure; adds a screen.
- Recommendation: A, because it meets WCAG 2.2 AA with no new screen and keeps the toast as the one place to undo.
- Status: answered 2026-10-19: A (see decisions.md)

### Q-048 · Does a live dot pulse the whole time Claude waits, or only when its state starts? [blocking]
- Affects: components/atoms/LiveDot.md, components/organisms/AttentionPanel.md, components/molecules/StatTile.md, components/organisms/ClaudeWorkingPanel.md, screens/home.md
- Why it matters: a waiting question can pulse for hours, and on Home one question pulses in three places at once (header, panel, Waiting tile), plus every progress dot. WCAG 2.2.2 (Pause, stop, hide) needs motion lasting more than 5 s to be stoppable from the page; the Windows reduced-motion setting alone does not count. Raised by the ux-designer (F-053, CR-007).
- Options:
  A. Entrance cue: a dot pulses 3 times (about 5 s) when its state starts or changes, then stays steady with a static ring. Reduced motion: no pulse. Meets 2.2.2 and is quieter; a long wait no longer moves.
  B. Keep the continuous pulse, and add a "Reduce motion" switch in Settings that stops it. Meets 2.2.2 and keeps today's look; one more setting.
  C. A's entrance cue everywhere, plus a continuous pulse only on the newest waiting question in the Waiting for you panel, with B's switch. Keeps the strongest signal; the most rules.
- Recommendation: A, because it meets the floor with no setting, and the waiting colour, count and toast still mark the question.
- Status: answered 2026-10-19: A (see decisions.md)

### Q-049 · Where does a mouse user place a card at a position in a lane without dragging? [blocking]
- Affects: flows/move-task.md, components/molecules/TaskCard.md, components/organisms/Board.md, screens/task-drawer.md
- Why it matters: placing a card at a position within a lane is drag-only for a pointer. Keyboard drag exists, but WCAG 2.5.7 (Dragging movements) needs a single-pointer alternative. The drawer's Move to changes only the status (the card goes to the top of the lane). Raised by the ux-designer (F-030, CR-008).
- Options:
  A. In the drawer: next to Move to, a Position control (Top of lane · Move up · Move down · Bottom of lane). Cards keep exactly one next action; reordering by pointer means opening the drawer.
  B. On the card: a "…" menu with Move up, Move down and Move to ‹status›. Faster; adds a second control to every card, against "one next action per card".
  C. On the card, shown only on hover or focus: up and down arrows. Fast; still a second control, and hover-only controls are hard to find.
  D. Clicking or tapping the card's grip without dragging (under the 5 px mouse threshold, or a tap shorter than the 200 ms touch hold) opens a small Move menu: Move to top, Move up, Move down, Move to bottom, then "Move to ‹status›" for each other lane. Enter on the grip opens the same menu; Space still picks the card up to drag. The grip is already on every card that isn't read-only (it is the keyboard drag handle), so no control is added and "one next action per card" holds. Tooltip: "Drag to move, or click for options". Trade-off: Juan has to discover that the grip can be clicked. Proposed by the ux-designer (mockup: canvas "UI parts", artboard "Molecules", section "TaskCard · Move menu (Q-049 option D)").
- Recommendation: D, with A as the fallback (the drawer's Position control), because it meets 2.5.7 right on the board, adds no control, and keeps the one-action-per-card rule.
- Status: answered 2026-10-19: D (see decisions.md)

### Q-050 · Can a new question replace a toast that has an action, such as Undo? [non-blocking]
- Affects: components/molecules/Toast.md, flows/answer-claude.md
- Why it matters: Q-047 says a toast with an action stays "until closed or replaced by the next toast", and Q-046 says the question toast "steps aside" for other toasts. When a question arrives while "Deleted ‹task›" with Undo is showing, the two answers point different ways: one says the question replaces Undo, the other says the question waits.
- Options:
  A. The question waits behind any toast with an action and shows when it closes. Undo is never lost; the question toast may wait a long time, while the header count, the Waiting for you panel and the Windows notification still show the question.
  B. The question replaces any toast. Questions show at once; an Undo on screen is lost with no warning.
  C. The question waits only behind an Undo toast and replaces View and Open toasts. Only Undo is protected; one more rule.
- Recommendation: A, because Q-046 was chosen so Undo is never lost, and the question already shows in three other places.
- Status: answered 2026-10-19: A (see decisions.md)

### Q-051 · Does a dot pulse when a page opens on a task that is already working or waiting? [non-blocking]
- Affects: components/atoms/LiveDot.md, screens/home.md, screens/project-board.md
- Why it matters: Q-048 makes a dot pulse 3 times "when its state starts or changes". Opening Home or a board on a question that has waited for an hour is neither, but a reasonable build could still treat each page load as a start, so every navigation would set the dots pulsing again.
- Options:
  A. No. Dots already in their state show steady when a page opens; only a change seen while the page is open pulses. Calm; a waiting question on a newly opened page is marked by its colour, count and toast, not motion.
  B. Yes. Every page open pulses the dots it shows once. Draws the eye each time; moving between pages keeps restarting motion.
- Recommendation: A, because it keeps "a pulse means something just happened" true.
- Status: answered 2026-10-19: A (see decisions.md)

---

## Raised from tech-lead change requests (2026-10-19)

### Q-052 · Does the model picked in Settings also drive the command bar and the calendar refresh? [non-blocking]
- Affects: screens/settings.md, flows/command-bar.md, components/organisms/AgendaPanel.md
- Why it matters: TR-004 from the tech lead reports that Juan answered the tech lead's TQ-002 with B (one model for all three) on 2026-10-19, but plan/open-questions.md still shows TQ-002 as "open (assumed A)", and a decision relayed by another agent is not recorded as Juan's until the coordinator confirms it. It also has a cost side: by the tech lead's measurement, a calendar refresh loads about 50K tokens and runs about 60 times a day, so B with Opus is roughly $25 a day (about $3 on Haiku), and the Assistant's "about 3¢ a message" labels would no longer describe what the Select costs.
- Options:
  A. No. The command bar uses Sonnet and the calendar uses Haiku, fixed in config; Settings → Weekly sync Assistant keeps its Model field as it is. Cheapest; two models Juan cannot change.
  B. Yes. One "Claude model" field drives the Assistant, the command bar and the calendar refresh. One knob; Opus makes the calendar the largest cost in the app.
  C. Two fields: the Assistant's model, and a second "Command bar and calendar" model (default Haiku). Juan controls both; one more setting.
- Recommendation: if Juan has already said B, record B. If not, C, because it keeps Juan in control without tying the Assistant's accuracy to the calendar's cost.
- Status: answered 2026-10-19: B (Juan, in this session; see decisions.md)

### Q-053 · Does Settings show what Command Center's own Claude calls cost? [non-blocking]
- Affects: screens/settings.md
- Why it matters: TR-004 adds a read-only line under the model field, built from Command Center's log of its own `claude -p` calls ("Last 7 days: $1.84 across 212 calls · Assistant 31 · command bar 40 · calendar 141."), and says Juan asked for it. No product source records that request, and it adds scope to Settings.
- Options:
  A. Yes, as TR-004 describes: last 7 days, total cost, call count and a count per feature; "No Claude calls in the last 7 days." when empty; refreshed when Settings opens; only Command Center's own calls, never Juan's sessions.
  B. Not in v1; the cost log stays an engineering tool.
- Recommendation: A, because the calendar's cost depends on the model chosen (Q-052) and the line shows Juan the effect of his choice.
- Status: answered 2026-10-19: A (Juan, in this session; see decisions.md)

## Raised from tech-lead change requests (2026-11-08)

### Q-054 · Should Command Center tell Juan that its hooks run in every Claude session on the computer, desktop app included? [non-blocking]
- Affects: flows/install-claude-hooks.md, screens/settings.md, components/organisms/Banner.md
- Why it matters: spike T12.02 (TR-027) showed the hooks reach every Claude Code session at once, already-running ones and the Claude desktop app's Code tab included, not only sessions Command Center starts. The first-run Banner and the Settings row say what the hooks do but not where they run. Nothing changes for Juan's own sessions (the script sends no conversation text and exits within 1 second), so this is only about disclosure.
- Options:
  A. Say nothing more; the current Banner ("Your own hooks were not changed.") and Settings row stay as written. No new copy; the reach is documented in the flow only.
  B. Add a caption under the Settings hooks row: "Runs in every Claude Code session on this computer, in a terminal or the Claude desktop app. Only sessions linked to a task change anything." Visible where Juan manages the hooks; one more line in Settings.
  C. As B, and add the same sentence to the first-run Banner. Juan learns it at the moment the hooks arrive; the Banner gets longer.
- Recommendation: A, because Juan set up and watched the spike himself and the hooks change nothing in sessions that are not linked to a task; B is the cheap fallback if he wants it on screen.
- Status: open (requirements written with A, assumed, pending Q-054)

## Raised from the tech lead's TR-035 (v2, 2026-11-18)

Requirements for these live in `v2/`. TQ-009 to TQ-018 are Juan's settled v2 answers and are not asked again; TQ-019 is Juan's own open question (planned A) and is not repeated here.

### Q-055 · Where does a project list its Claude sessions that are not tied to a task? [blocking]
- Affects: v2/flows/project-and-general-sessions.md, v2/sessions.md, screens/project-board.md, screens/project-context.md (T16.05)
- Why it matters: Juan wants to open a session "from a project", so those sessions need a home. The settled rule says projects have only Board and Context tabs; a third tab would change that rule, and only Juan can.
- Options:
  A. A "Claude sessions" section on the Context tab, under CLAUDE.md. Keeps two tabs; one more click from the board, easy to forget.
  B. A short strip on the Board tab above the lanes: New session, the 3 most recent sessions, "Show all (N)". Keeps two tabs and stays where Juan works; takes height from the lanes.
  C. A third tab, "Claude sessions", with a count of the ones waiting. Clearest home; changes the two-tab rule (that rule was about removing Git details, not about sessions).
  D. Under the project in the sidebar. Always visible; the sidebar gets long with several projects.
- Recommendation: C, because sessions are a new kind of thing that deserves its own place, and the two-tab rule was made to remove the Code tab, not to limit Claude.
- Status: assumed C (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with C; see decisions.md 2026-11-19.

### Q-056 · What is a general conversation in v2? [blocking]
- Affects: v2/flows/project-and-general-sessions.md, v2/sessions.md, screens/general-tasks.md, components/organisms/Sidebar.md (T16.05, T18.02)
- Why it matters: v1 ties every general conversation to a general task. Juan's v2 words list "a general conversation" beside tasks and projects, which may mean a conversation with no task at all.
- Options:
  A. Both: general tasks keep their conversation (Talk to Claude about this), and a General entry in the sidebar lists free-standing conversations with New conversation. Quick questions don't become tasks; one more list.
  B. Only per general task, as v1. Every conversation is a card on General tasks; the command bar's "talk to Claude about …" already makes one in one step. Nothing new to learn; quick questions clutter the board.
  C. Only free-standing: general tasks lose their conversation; existing ones move to the list. One kind of conversation; breaks the v1 "conversation saved with the task" decision.
- Recommendation: A, because it keeps every v1 conversation where it is and gives quick questions a place that is not the board.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-057 · Do sessions without a task show on Home and raise toasts? [blocking]
- Affects: v2/sessions.md rules 3 and 18, v2/flows/answer-claude.md, screens/home.md, components/organisms/AttentionPanel.md, components/organisms/ClaudeWorkingPanel.md, components/molecules/StatTile.md
- Why it matters: a project session or general conversation can stop and wait for Juan's permission. If it shows nowhere but its own list, it can wait for hours unseen; if it shows on Home, Home's waiting count is no longer a count of tasks.
- Options:
  A. Yes: they appear in Home's Waiting for you and Claude is working on, raise the same toast and OS notification, and count in Home's waiting numbers (header, panel and tile agree). Board, sidebar and project counts stay tasks only. Nothing waits unseen.
  B. Toast and OS notification only; not on Home. Juan hears about it once; after closing the toast it is visible only in its list.
  C. Nothing outside their own list. Quietest; easy to miss a waiting session.
- Recommendation: A, because the product's rule is that the few things that need Juan are the ones that light up, wherever they come from.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-058 · Which model does a new Claude session use by default? [non-blocking]
- Affects: v2/flows/start-in-claude.md, v2/sessions.md rule 27, screens/settings.md (T16.04, T16.06)
- Why it matters: the tech lead proposed "the Settings model", but Juan decided (Q-052) that the Settings model drives the Assistant, the command bar and the calendar. Using it for sessions widens that decision: picking Haiku to save on notes would also make coding sessions Haiku.
- Options:
  A. Claude Code's own default (what Juan's terminal uses). The Settings model stays as Q-052 says. Sessions behave like Claude Code; one less thing to set.
  B. The Settings "Claude model" for sessions too; its caption changes. One model everywhere; cheap Assistant settings make sessions weaker.
  C. A separate "Model for Claude sessions" in Settings. Full control; one more setting.
- Recommendation: A, because it keeps Q-052 as decided and makes in-app sessions match the terminal.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-059 · What happens to a project's running Claude sessions when it is archived? [non-blocking]
- Affects: v2/sessions.md rule 21, flows/archive-and-unarchive.md, screens/dialogs.md
- Why it matters: v1 (Q-008) stopped background runs on archive but left desktop conversations running, because the app could not stop them. In v2 every session runs in the app, including ones Juan is chatting in.
- Options:
  A. Archiving stops every working or waiting session of the project (tasks and project sessions); conversations are kept; after unarchiving they show "Stopped when the project was archived. Respond to continue." (Q-038). Same rule as v1's background runs; Juan may cut off a chat he was in.
  B. Archiving is refused while Claude works: "Claude is working in ‹N› sessions. Stop them first." Nothing is cut off; one more step.
  C. Sessions keep running read-only until they finish. Nothing is cut off; an archived project keeps changing, which breaks "archived is read-only".
- Recommendation: A, because the archive dialog already lists what stops, and it keeps one rule for every session.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-060 · Can a project session be turned into a task? [non-blocking]
- Affects: v2/flows/project-and-general-sessions.md (R-CL-15, LATER in v1)
- Why it matters: Juan may start exploring in a project session and then want the board to track it.
- Options:
  A. Not in v2; R-CL-15 stays LATER. Juan makes a task and starts it separately. Less to build.
  B. "Make it a task" in the session header: creates a task in that project (title = session title), moves the session to it, and the card follows it from then on. Small; the board can show work that began as a question.
- Recommendation: A for v2, because one-click Start in Claude already covers tracked work; B as a follow-up if Juan misses it.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-061 · Can project sessions and general conversations be deleted? [non-blocking]
- Affects: v2/flows/project-and-general-sessions.md, screens/dialogs.md (toasts)
- Why it matters: without a way to remove them, the lists only grow; with one, Juan could lose a conversation he wanted.
- Options:
  A. Delete session in the session's menu, with an Undo toast; Claude's own conversation file stays on disk (R-DATA-2). Same pattern as Delete task.
  B. No delete; lists show the newest 20 and "Show older (N)". Nothing is ever lost; old sessions pile up.
- Recommendation: A, because it reuses the Delete task pattern and the transcript is never touched.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-062 · Should Command Center tell Juan once that Claude keeps working after he closes it? [non-blocking]
- Affects: v2/flows/background-helper.md, components/organisms/Banner.md
- Why it matters: with TQ-012 = B, closing the app no longer stops Claude, and there is no dialog on quit. Without a word, a session still running after close can surprise him (memory use, a request waiting).
- Options:
  A. No notice. The Settings → Machine row explains it for whoever looks.
  B. A one-time closable banner the first time a session starts: "Claude keeps working after you close Command Center. You can stop it in Settings → Machine." [Open Settings] [Close]. Said once, at the moment it matters.
  C. A short line in every session header while Claude works ("Keeps working if you close Command Center"). Always visible; repeats forever.
- Recommendation: B, because it tells him once and then stays quiet.
- Status: **answered A** (Juan, 2026-11-19, with TR-037): no notice. C-HLP-17 removed; see decisions.md "Juan's answers on the tray, closing and keys".

### Q-063 · Should there be one command that quits Command Center and stops Claude? [non-blocking]
- Affects: v2/flows/background-helper.md, screens/settings.md; conflicts with T20.03 (see the TR-035 answer)
- Why it matters: "Stop background helper" in Settings stops Claude, but the app starts a fresh helper at once because its window needs one. To replace the app on the Mac, or to end the day with nothing running, Juan would otherwise wait 10 minutes for the helper's idle exit or use a command line.
- Options:
  A. No. Stop background helper plus the 10-minute idle exit; the Mac update uses `--stop-helper` from Terminal.
  B. "Quit and stop Claude" in the app menu and in Settings → Machine, with the Stop confirm ("Stop and quit"). One clear way to end everything.
- Recommendation: B, because it makes the Mac update and end-of-day possible without a command line, for one small command.
- Status: **answered B** (Juan, 2026-11-19): also in the tray menu (TQ-019 = C). Confirm C-HLP-18; see v2/flows/background-helper.md section 4a.

### Q-064 · What does the line after each Claude turn show? [non-blocking]
- Affects: v2/screens/session-view.md, v2/copy.md C-CHAT-3 (TR-036 item 2)
- Why it matters: Claude reports a duration and an estimated cost per turn. Juan's sessions draw from his plan, not per call, and Q-053 keeps his own sessions out of the Settings cost line; a dollar figure here could mislead.
- Options:
  A. Duration only: "Worked for 2 min 14 s".
  B. Duration and estimated cost: "Worked for 2 min 14 s · about $0.42". Shows the weight of a turn; may read as a bill.
  C. Nothing.
- Recommendation: A, because it says how long Claude took without suggesting a charge.
- Status: assumed A (main thread, unattended run, 2026-11-19; Juan to confirm). Requirements written with A; see decisions.md 2026-11-19.

### Q-065 · Does Home's Waiting tile count Claude sessions that have no task? [non-blocking]
- Affects: v2/sessions.md rule 3, v2/copy.md C-HOME-1, screens/home.md (count rules), components/molecules/StatTile.md, components/organisms/AttentionPanel.md (raised by the ux-designer's CR-V2-03)
- Why it matters: Q-057's option A (assumed) says Home's header, panel and tile agree. But v1 also says the tiles sit under "All tasks" and equal the sum of the project cards, and project cards count tasks only. Both cannot hold once a project session or general conversation waits.
- Options:
  A. The tile counts tasks only (equals the project cards); the header line and the Waiting for you panel count every waiting session. The tile can read lower than the header, and the tile stays a count of tasks as its caption says.
  B. The tile counts sessions too (equals the header and panel). Home's three waiting numbers agree; the tile no longer equals the sum of the project cards, and "All tasks" counts things that are not tasks.
- Recommendation: A, because the tiles are labelled as task counts, and the header line now names sessions ("Claude is waiting for you in 2 sessions"), so a different number reads as a different thing.
- Status: open (requirements written with A, assumed, pending Q-065)

### Q-066 · Does the sidebar show the background helper's status? [non-blocking]
- Affects: v2/flows/background-helper.md, v2/copy.md C-HLP-20, components/organisms/Sidebar.md (drawn by the ux-designer in handoff/v2/screens/session-lists.md; not in a CR)
- Why it matters: the product rule is that the helper is invisible in daily use; the design adds "Background helper: ‹n› working" to the sidebar so Juan sees that closing the app will not stop Claude.
- Options:
  A. No sidebar line. Settings → Machine and the one-time notice (Q-062) are enough; the sidebar stays as v1.
  B. Always shown, "Background helper: 0 working" included. Always there to check; a line that is usually noise.
  C. Shown only while one or more sessions work or wait, linking to Settings → Machine. Visible exactly when closing the app leaves something running; quiet otherwise.
- Recommendation: C, because it tells Juan only when it matters and adds no noise on a quiet day.
- Note 2026-11-19: Q-062 is answered A (no one-time notice), so option A now means only Settings → Machine plus the tray menu's working row (DQ-014, assumed). Recommendation unchanged.
- Status: open (requirements written with C, assumed, pending Q-066)

## Raised from the tech lead's TR-039 (v2, 2026-11-20)

The product answer to TR-039 is in `v2/screens/session-view.md`, section "Messages Claude never took". Settled and not asked: a Not sent message is never re-sent without Juan (TR-039 "why", the tech lead's plan, and the v2 rule that nothing acts without Juan).

### Q-067 · What does a queued message that Claude never took show, and what can Juan do with it? [non-blocking]
- Affects: v2/screens/session-view.md, v2/copy.md C-CHAT-24 to C-CHAT-26; tech lead's T16.02 AC 6b
- Why it matters: when Claude's process dies, messages Juan queued are lost. The tech lead planned a "Not sent" tag with no action, so Juan has to select, copy, paste and send each one himself.
- Options:
  A. They stay above the message box, tagged "Not sent", each with Send and Remove. One press sends it again when Juan chooses; nothing goes on its own.
  B. Tech lead's plan: they move into the conversation as Juan's messages, tagged "Not sent", with no action; Juan copies the text and sends it again himself. Least to build; a message Claude never read sits among the ones it did.
  C. Like B, plus one button that puts the text back in the message box to edit and send. Juan reviews before sending; two steps.
  D. Orca's way: Orca keeps such messages in its queue marked "Paused", each with Send, Edit and Delete, plus Resume to send them all in order. Most control; Edit and Resume are more to build.
- Recommendation: A, because it is one press to recover, Claude never acts without Juan, it keeps unread messages out of the conversation, and it is Orca's way without Edit and Resume.
- Status: **answered D** (Juan, 2026-11-20, Orca's way): messages Claude never took stay in the queue marked "Paused", each with Send, Edit and Remove, plus Resume to send them all in order. See v2/screens/session-view.md "Paused messages", copy C-CHAT-24 to C-CHAT-30. The button keeps the name Remove used on queued rows (C-CHAT-2), not Orca's "Delete", so the same action has one name.

### Q-068 · How long does a Not sent message stay? [non-blocking]
- Affects: v2/screens/session-view.md ("How long they stay")
- Why it matters: Claude's transcript never holds these messages, so unless Command Center saves them they vanish when the app quits, without a word.
- Options:
  A. Until Juan sends or removes it, or Command Center quits. Same rule as the text typed in the message box; nothing new to save.
  B. Saved with the session until Juan sends or removes it, even after the app quits or the computer restarts. Nothing is ever lost; more to build. This is Orca's way (it keeps its queue on disk).
- Recommendation: A, because it matches how the typed draft already behaves and the case is rare (a crash with messages queued); choose B if losing that text once would bother you.
- Status: **answered A** (Juan, 2026-11-20): a paused message stays until Juan sends or removes it, or Command Center quits; same rule as the typed draft. What "quits" means while the background helper keeps running is Q-072.

### Q-069 · After Stop, an error or a usage limit, does Claude start on the next queued message by itself? [non-blocking]
- Affects: v2/screens/session-view.md (AC 25, AC 26), v2/sessions.md rule 13; built behaviour in T15.04 (`server/claude/sdk/manager.ts`, `onTurnEnded`)
- Why it matters: today the build sends the next queued message right after any turn ends, Stop and errors included. So pressing Stop with a message queued makes Claude start again at once, and after a usage limit it sends straight into the limit, although C-CHAT-7 says Claude "doesn't retry on its own".
- Options:
  A. Keep the build: the queue always moves on. Stop stops only the current turn; Claude keeps going with what Juan queued.
  B. The queue moves on only after a turn that finished normally or a request Juan answered. After Stop, an error or a usage limit, queued messages turn "Not sent" and wait for Juan, the same as after a crash.
  C. Orca's way: Stop or a failed send pauses the queue; the messages show "Paused" with Send each, and a Resume button sends them all in order.
- Recommendation: B, because Stop then means stop, a limit is not hit twice, and there is one rule and one look for every message Claude did not take.
- Status: **answered C** (Juan, 2026-11-20, Orca's way): Stop or a failed send pauses the queue; the messages show "Paused" with Send on each and a Resume button that sends them all in order. After Stop, an error or a usage limit Claude does not start on the next queued message by itself. See v2/sessions.md rule 13 and v2/screens/session-view.md "Paused messages". Whether a turn Juan starts himself lifts the pause is Q-070.

## Raised from Juan's answers on paused messages (v2, 2026-11-20)

Q-067 D, Q-068 A and Q-069 C settle the Paused model (Orca's way). These four are what the answers leave open. Orca's behaviour was read from its local copy (`research/orca`, queue cards, queue header and the host's queue-pause rules).

### Q-070 · When Juan starts a turn himself, do the paused messages follow it? [non-blocking]
- Affects: v2/screens/session-view.md ("Paused messages", Send; AC 21), v2/sessions.md rule 13
- Why it matters: after a Stop, Juan often types a correction or presses Send on one paused message. Whether the other paused messages then go after that turn decides if "Paused" means "until I press Resume" or "until I talk to Claude again".
- Options:
  A. Orca's way: any turn Juan starts (a message from the message box, or Send on one paused message) lifts the pause; when that turn ends normally, the rest go to Claude in order, one per turn. Fewer presses; messages written before a Stop can go out after a correction that replaced them.
  B. They stay Paused until Juan presses Resume or Send on each, however many turns run in between. Nothing written before the stop goes without a press on it; one extra press when Juan does want them.
- Recommendation: B, because it keeps "Claude does not start on a queued message by itself" true in every case, and Juan usually stops Claude because the plan changed.
- Status: **answered A** (Juan, 2026-11-20, Orca's way): any turn Juan starts in the chat (a message from the message box, Send on one paused message, or Resume) lifts the pause; the other paused messages turn "Queued" and go in order, one per turn, after that turn ends normally. The pause lifts only when Claude gets the message (a failed send changes nothing). C-CHAT-26 reworded, C-CHAT-34 added. See v2/screens/session-view.md "When the pause lifts", v2/sessions.md rule 13. Whether a turn typed in the terminal lifts it is Q-074.

### Q-071 · Can ordinary queued messages be edited too? [non-blocking]
- Affects: v2/screens/session-view.md (composer, queued rows), v2/copy.md C-CHAT-2
- Why it matters: Q-067 gives paused messages Edit. Queued messages (Claude still working) have only Remove; Orca lets Juan edit those too, holding the message back while the edit is open.
- Options:
  A. No: queued rows keep Remove only (current rule; Edit stays a Could). To change one, Juan removes it and types it again.
  B. Orca's way: queued rows get Edit as well; the message is held while the edit box is open, and Save puts it back in its place in the queue. Same Edit everywhere; the hold while a turn ends is more to build and test.
- Recommendation: A for v1, because a queued message leaves on its own within minutes and Remove plus retyping covers the rare fix; B can follow without changing anything else.
- Status: **answered B** (Juan, 2026-11-20, Orca's way): queued rows get Edit; while the edit box is open the queue waits at that message (Orca's edit lease is a barrier: messages after it wait too, messages ahead go), and Save or Cancel lets it go on in the same place. See v2/screens/session-view.md "Editing a queued message", copy C-CHAT-2, C-CHAT-28, C-CHAT-33. What happens when Juan leaves the page with the edit open is Q-075.

### Q-072 · Do paused messages survive closing the window while Claude keeps running? [non-blocking]
- Affects: v2/screens/session-view.md ("How long they stay", AC 33), v2/sessions.md rule 16
- Why it matters: Q-068 says a paused message stays "until Command Center quits". But closing the window and Quit leave Claude and the background helper running (rule 14, TQ-012 B), and the queue lives in the helper. On Windows closing the window is Quit, so the reading changes how often Juan loses them.
- Options:
  A. They live as long as the background helper: closing the window and Quit keep them; Quit and stop Claude, Stop background helper, a helper restart and a computer restart lose them, without a word (Q-068). The helper's idle exit waits while a paused message exists. Nothing new to save; the helper may stay up longer.
  B. They live as long as the window: closing the window or Quit drops them, though Claude keeps running. Matches the typed draft exactly; closing the window on Windows loses them.
- Recommendation: A, because the messages are already in the helper and a window close should not lose what Claude is still waiting on.
- Status: **answered A** (Juan, 2026-11-20): paused messages live as long as the background helper; closing the window and Quit keep them; Quit and stop Claude, Stop background helper, a helper restart and a computer restart lose them without a word; the helper's idle exit waits while one exists (an archived project's included, TR-040 item 1).

### Q-073 · Is there a "Remove all" for paused messages? [non-blocking]
- Affects: v2/screens/session-view.md ("Paused messages", Remove), v2/copy.md
- Why it matters: Orca puts "Clear all" beside Resume. Juan's answer names Send, Edit, Remove and Resume, not a clear-all.
- Options:
  A. No: Remove on each row. Nothing is lost by one stray press; more presses after a long queue.
  B. Orca's way: "Remove all" beside Resume, no confirm, no undo. One press; one slip loses every paused message.
  C. "Remove all" with a confirm ("Remove ‹n› paused messages?"). Safe and quick; one more dialog to build.
- Recommendation: A, because a paused queue rarely holds more than two or three messages and Juan's answer did not ask for it.
- Status: **answered B** (Juan, 2026-11-20, Orca's way): "Remove all" beside Resume on the paused line, no confirm, no undo; it removes paused rows only (queued rows stay) and is disabled while a row is being edited. Copy C-CHAT-31, C-CHAT-32.

## Raised from Juan's answers Q-070 to Q-073 and TR-040 (v2, 2026-11-20)

### Q-074 · Does a turn Juan types in the terminal send the paused messages? [non-blocking]
- Affects: v2/screens/session-view.md ("When the pause lifts", AC 40), v2/flows/switch-view.md, v2/copy.md C-SW-6
- Why it matters: Q-070 A says any turn Juan starts lifts the pause. A session can also be in the terminal view (Claude Code's own screen), where there is no queue and paused messages are not shown. Stop and switch now pauses the queue (TR-040), so this case is common: Juan stops, switches, types in the terminal, and comes back.
- Options:
  A. No: only a turn started in the chat lifts the pause. In the terminal the messages stay Paused and wait for Juan in the chat. Nothing is typed into Claude Code's screen for Juan; the C-SW-6 line ("they wait for you in the chat") stays true.
  B. Yes: when a terminal turn ends normally, Command Center types the paused messages into the terminal one by one. Same rule in both views; Command Center types into a screen Juan is using, and the paused messages are out of sight there.
  C. Orca has no equivalent: its terminal and its chat are separate sessions, so nothing in Orca decides this (listed so the Orca option is visible; it amounts to A).
- Recommendation: A, because the terminal is Juan typing to Claude Code directly, and typing on his behalf there would be a send he cannot see coming.
- Status: open (requirements written with A, assumed, pending Q-074)

### Q-075 · What happens to a held queued message when Juan leaves the page with its edit open? [non-blocking]
- Affects: v2/screens/session-view.md ("Editing a queued message", AC 39)
- Why it matters: Q-071 B holds a queued message while its edit box is open, and the queue waits at it. If Juan closes the page or the window with the box open, Claude would sit idle with his next messages unsent for as long as he is away.
- Options:
  A. Orca's way: the hold lasts only while the edit box is on screen and lapses within 2 minutes of the page or window closing; the message then goes with its saved text. The unsaved text comes back if Juan reopens the page while the message is still queued or paused; if Claude took it, the unsaved text is dropped.
  B. The hold lasts until Juan saves or cancels, however long he is away. The edit is never overtaken; Claude may sit idle for hours with messages waiting.
  C. Closing the page cancels the edit at once (old text kept, unsaved text dropped) and the queue goes on. Simple; the unsaved text is always lost.
- Recommendation: A, because the queue never stalls unseen and Juan only loses an unsaved edit when Claude already acted on the old text.
- Status: open (requirements written with A, assumed, pending Q-075)

## Raised from chat parity with Orca (v2, 2026-12-13)

Juan chose full parity with Orca's native chat on 2026-12-13 (decisions.md). Inventory and requirements: `chat-parity/`. Questions are written with the recommendation (assumed) except the blocking ones.

### Q-076 · How does Orca's chat code come into ours? [blocking]
- Affects: chat-parity/stack.md, every CP item, the helper's normalizer (`server/claude/sdk/normalize.ts`), `shared/chat.ts`
- Why it matters: Orca's chat components read its zustand store, call Electron main through `window.api` and expect Orca's transcript model (`src/shared/native-chat/`, 258 files; `src/main/native-chat/`, 1,158 files). Ours reads the background helper over HTTP and SSE with a 9-kind `ChatItem`. Juan's rule is to copy, not reinvent, so how much of Orca's plumbing comes too decides every ticket.
- Options:
  A. Orca's way, wholesale: bring Orca's store, bridge and transcript model into the renderer and feed them from our helper through one adapter. Closest to Orca and easiest to re-sync; adds zustand, a `window.api` layer and tens of thousands of lines we must own.
  B. Copy each component and rewrite its data side onto our `ChatItem`, cache and helper routes. Smallest footprint; every component is touched, so re-syncing with Orca later is manual.
  C. Mixed: copy Orca's presentational pieces (markdown, code, diffs, tool lines, cards, queue rows, gallery) nearly as they are, and rewrite the stateful ones (composer, dock, find, subagents) on our data; extend our `ChatItem` to carry what Orca's rows show.
- Recommendation: C, because it keeps Orca's look and behaviour where they live (the components) without moving our helper architecture, which v2's background sessions depend on.
- Status: **answered A** (Juan, 2026-12-13, Orca's way): Orca's zustand store, a `window.api`-style bridge and Orca's transcript model come in wholesale, fed from our helper through one adapter.

### Q-077 · Whose look does the chat use: Orca's or our design system's? [blocking]
- Affects: chat-parity/README.md, every CP item, the design system (designer), `src/ds/`
- Why it matters: Juan wants the chat to "look pretty much the same" as Orca. Orca draws it with shadcn on Tailwind, its own tokens and lucide icons; the rest of Command Center uses the CC design system. Two engineers would build different things.
- Options:
  A. Orca's look inside the chat: its components, spacing, icons and tokens; the rest of the app stays CC. Looks most like Orca; the chat looks different from the board and Home.
  B. Orca's layout, components, states and icons, drawn with CC colour, type and spacing tokens (light and dark). Looks like Orca in shape and behaviour, like Command Center in colour and type; the designer maps Orca's tokens once.
  C. Move the whole app to Orca's look. One look everywhere; reopens the design system for every screen.
- Recommendation: B, because the chat then reads as part of Command Center while every layout, state and control is Orca's.
- Status: **answered C** (Juan, 2026-12-13): the whole app moves to Orca's look, not only the chat. Reopens the design system for every screen; raised Q-090.

### Q-078 · Does the message box move to Orca's Tiptap editor? [blocking]
- Affects: chat-parity/composer.md CP-39 to CP-45, CP-52; queue-viewport-media.md CP-67; Composer in the design system
- Why it matters: Orca's file mentions, skill pills, pasted-text and image pills, side chat, reply quotes and the code-language picker are Tiptap nodes. Our box is a plain text area. Copying them needs Tiptap 3 (MIT, about ten packages).
- Options:
  A. Orca's way: adopt Tiptap and copy Orca's editor. Every pill and picker comes as Orca built it; a new editor dependency and a rewrite of our box (queued-row edit included).
  B. Keep the text area; mentions and skills become plain text tokens (`@path`, `/skill`) with Orca's pickers above it. Smaller; no pills, no rich paste, side chat and quotes rewritten.
- Recommendation: A, because without it seven of Orca's composer features cannot be copied at all, only reinvented, which Juan ruled out.
- Status: **answered A** (Juan, 2026-12-13): adopt Tiptap 3 and copy Orca's editor.

### Q-079 · Does the permission picker get Orca's "Full access"? [non-blocking]
- Affects: chat-parity/composer.md CP-48, v2/sessions.md rule 26
- Why it matters: full parity includes Orca's "Full access" ("Never asks before edits or commands"). TQ-016 A (Juan, 2026-11-18) says skipping all permissions is never offered.
- Options:
  A. Keep TQ-016 A: Ask, Accept edits, Auto, Plan; no Full access.
  B. Orca's way: add Full access, with Orca's description.
- Recommendation: A, because Juan settled it for safety and Auto already covers "don't ask me" with a review.
- Status: **answered B** (Juan, 2026-12-13, Orca's way): Full access is added to the permission picker. Reverses TQ-016 A. Raised Q-093.

### Q-080 · Where does a fork or a side chat live? [non-blocking]
- Affects: chat-parity/transcript.md CP-11, composer.md CP-52, v2/sessions.md rule 1, v2/flows/project-and-general-sessions.md
- Why it matters: Orca's Fork and `/btw` open a new chat. Our rule 1 says one session per task, so a fork of a task's session cannot be that task's second session.
- Options:
  A. A fork is a project session of the same project (no task), or a general conversation when forked from one; titled "Fork · ‹title›".
  B. A fork of a task session makes a new task "Fork · ‹task title›" in Pending, with the fork as its session.
  C. No Fork or `/btw` on task sessions; only on project sessions and general conversations.
- Recommendation: A, because it keeps rule 1 and the board unchanged and is closest to Orca (a new chat in the same workspace).
- Status: **answered A** (Juan, 2026-12-13): a fork or side chat is its own session (a project session without a task, or a general conversation), titled with Orca's fork mark ("Fork · ‹title›").

### Q-081 · How does "Also rewind workspace files" work? [non-blocking]
- Affects: chat-parity/transcript.md CP-10
- Why it matters: Orca restores files from a Git snapshot it takes per turn. ADR-019 left Orca's checkpointing out, and project surfaces show no Git. The Agent SDK we ship has its own file checkpoints (`enableFileCheckpointing`, `rewindFiles`).
- Options:
  A. Rewind the chat only; files stay as they are (Orca's base dialog without the box).
  B. Rewind chat and files through the SDK's file checkpoints; Orca's dialog and words, no Git messages.
  C. Orca's way: Git snapshots per turn, Orca's Git messages (index locked, not a Git repository).
- Recommendation: B, because it gives Orca's feature without Git on project surfaces or Orca's checkpoint machinery.
- Status: **answered C** (Juan, 2026-12-13, Orca's way): Git snapshots per turn and Orca's Git messages. Reverses ADR-019 "not taken: checkpointing" and the "no Git on project surfaces" rule for this feature. Raised Q-092.

### Q-082 · Does a chat continue by itself when a usage limit resets? [non-blocking]
- Affects: chat-parity/usage-mcp-session.md CP-75, v2/screens/session-view.md ("Usage limit": "Command Center never sends at a time of its own choosing")
- Why it matters: Orca offers "Orca will continue this chat at ‹time›" with "Don't continue at ‹time›". Our paused-message rules, from Juan's Q-069 C, say nothing is sent when the limit resets.
- Options:
  A. No: the card shows when Juan can continue; Juan presses Continue or sends.
  B. Orca's way: continue at the reset time, on by default, with "Don't continue at ‹time›" on the card and a setting; paused messages stay Paused.
  C. Orca's mechanism, off by default; Juan turns it on in Settings.
- Recommendation: B, because Juan picks Orca's way and the card always shows the time and a one-press cancel.
- Status: **answered B** (Juan, 2026-12-13, Orca's way): auto-continue at the reset time, on by default, with "Don't continue at ‹time›" and a setting. Reverses the "never sends at a time of its own choosing" rule (session-view.md, from Q-069 C).

### Q-083 · Can a chat move to another account when it hits a limit? [non-blocking]
- Affects: chat-parity/usage-mcp-session.md CP-76, ADR-022 §4, TQ-029
- Why it matters: Orca offers "Switch account" on a usage limit and shows "Moved to ‹account›". TQ-029 A (Juan, today) binds a session's account at creation; each account keeps its own `sessions/`, so a conversation would have to be copied to the other account's home.
- Options:
  A. No: the session keeps its account (TQ-029 A); the card links to Settings → Accounts.
  B. Orca's way, by hand: Switch account on the card rebinds this one session, copying its conversation to the new account's home.
  C. Automatic: move to the next signed-in account without asking.
- Recommendation: A for the first parity release, because it keeps today's decision and avoids moving conversation files between homes; B can follow.
- Status: **answered B** (Juan, 2026-12-13, Orca's way): Switch account, by hand, moves this one session to another account and copies its conversation to that account's home. Reverses TQ-029 A for that action only.

### Q-084 · Do replies show images and HTML previews? [non-blocking]
- Affects: chat-parity/transcript.md CP-05, CP-06, CP-07; `command-center/src/features/session/ChatItems.tsx` (today: images show alt text, raw HTML stays text)
- Why it matters: our chat was built not to fetch images or run HTML from Claude's text. Orca shows local images, gates remote ones behind a click and previews HTML in an inert frame.
- Options:
  A. Orca's way: local images shown, remote ones behind Orca's gate, HTML in an inert frame (no scripts, no network).
  B. Keep ours: alt text and code only.
- Recommendation: A, because Orca's gate and inert frame keep the safety reason for our rule while giving the feature.
- Status: **answered A** (Juan, 2026-12-13, Orca's way): local images shown, remote ones behind Orca's gate, HTML in an inert frame.

### Q-085 · Is dictation part of parity? [non-blocking]
- Affects: chat-parity/composer.md CP-46
- Why it matters: Orca's mic uses its own speech back end (`src/main/speech/`: downloaded local models or a transcription service). It is the biggest back end any one chat feature needs.
- Options:
  A. Orca's way: copy the speech back end and the mic.
  B. No in-app mic; the operating system's dictation (Win+H, macOS Dictation) already types into the box.
  C. Later: after the first parity release.
- Recommendation: C, because the box already accepts the OS's dictation and nothing else waits on it.
- Status: **answered A** (Juan, 2026-12-13, Orca's way): copy Orca's speech back end and mic. Raised Q-091.

### Q-086 · What is Claude's to-do list called? [non-blocking]
- Affects: chat-parity/transcript.md CP-18
- Why it matters: Orca titles Claude's TodoWrite list "Tasks" ("3 of 5 tasks completed"). In Command Center "Tasks" are the board's cards, which Claude's list never becomes.
- Options:
  A. "To-dos" ("3 of 5 to-dos completed").
  B. Orca's word, "Tasks".
- Recommendation: A, because one word should not name two things on the same screen.
- Status: **answered A** (Juan, 2026-12-13): "To-dos".

### Q-087 · Does the v2 release wait for chat parity? [blocking]
- Affects: chat-parity/README.md, plan (release hold, epics)
- Why it matters: v2 is already held for E21. Parity is 77 features (24 S, 36 M, 17 L) plus the stack change in Q-076 to Q-078: several times E21's size.
- Options:
  A. Hold v2 until every parity feature is done.
  B. Release v2 after E21 as it is; parity is the next epic and ships in v2 updates.
  C. Hold v2 for a short Must set (paced markdown, code highlighting, thinking, tool lines and diffs, to-dos, the permission and question cards, attachments, `/` commands, Steer, Find, context ring), the rest after.
- Recommendation: B, because nothing in today's v2 gets worse without parity, and parity tickets cannot start until Q-076 to Q-078 are answered.
- Status: **answered A** (Juan, 2026-12-13): hold the v2 release until all of chat parity and E21 are done ("I want everything I asked for the next release").

### Q-088 · In a task's chat, what do `/clear` and `/resume` do to the task? [non-blocking]
- Affects: chat-parity/transcript.md CP-22, usage-mcp-session.md CP-86, v2/sessions.md rules 1 and 2
- Why it matters: rule 2 says the task follows `/clear` and `/resume` typed in the terminal. Parity brings both commands to the chat view.
- Options:
  A. Same as the terminal: the task follows the conversation now in the chat.
  B. Not offered in a task's chat (they stay in project sessions and general conversations).
- Recommendation: A, because one rule for both views is simpler and Juan already accepted it for the terminal.
- Status: **answered A** (Juan, 2026-12-13): the task follows the conversation after `/clear` or `/resume` in the chat, as in the terminal.

### Q-089 · Whose words win where Orca's differ from ours? [non-blocking]
- Affects: chat-parity/README.md, every CP item, v2/copy.md
- Why it matters: copying Orca brings 2,000 English strings. Some differ from words Juan settled ("Auto" vs "Approve for me", "Remove" vs "Delete", our stopped and error rows C-CHAT-5 to C-CHAT-11).
- Options:
  A. Orca's words everywhere new; our settled words stay where they already exist; "Orca" becomes "Command Center" or is dropped, "the agent" becomes "Claude".
  B. Orca's words everywhere, settled ones included.
  C. Our voice: rewrite Orca's strings in the design system's voice.
- Recommendation: A, because it keeps what Juan settled and copies everything else as Orca wrote it.
- Status: **answered A** (Juan, 2026-12-13): Orca's words for everything new; settled words stay where they exist; "Orca" becomes "Command Center" or is dropped, "the agent" becomes "Claude".

## Raised from Juan's chat parity answers (v2, 2026-12-13)

### Q-090 · What do screens Orca does not have look like under Orca's look? [blocking]
- Affects: every screen in screens/ and v2/screens/, every file in components/, chat-parity/README.md, the design system (ux-designer)
- Why it matters: Q-077 C moves the whole app to Orca's look. Orca has a sidebar, panes, chat, settings and dialogs, but nothing like our board with drag, Home's tiles and panels, Due dates or Weekly sync notes. Two designers would do different things with those.
- Options:
  A. Keep our layouts and behaviour; redraw every screen with Orca's components, tokens, icons and type (shadcn on Tailwind, lucide). Each screen keeps what Juan already settled; only the look changes.
  B. Rebuild our screens on Orca's app patterns too (its sidebar, pane header, settings layout), moving our content into them. Closest to Orca; layouts and navigation change, so v1 screen requirements are reopened.
- Recommendation: A, because Juan's answer is about the look, and B would reopen screen decisions he has already settled (drag, one next action per card, Home's order).
- Status: **answered A** (Juan, 2026-12-13): keep our layouts and behaviour; redraw every screen with Orca's components, tokens, icons and type.

### Q-091 · Where does dictation turn speech into text? [non-blocking]
- Affects: chat-parity/composer.md CP-46
- Why it matters: Orca's speech back end (Q-085 A) has two sources: speech models downloaded to the computer and run locally (`transcribe-cpp`), or a cloud transcription service that needs an OpenAI-compatible API key and sends the audio there.
- Options:
  A. Orca's way: both, chosen in Settings; local by default.
  B. Local models only; no audio leaves the computer, a model download first.
  C. Cloud only; nothing to download, audio goes to the service and needs a key.
- Recommendation: A, because it is Orca's way and the default keeps audio on the computer.
- Status: **answered A** (Juan, 2026-12-13, Orca's way): both speech sources, chosen in Settings; local by default.

### Q-092 · May Command Center write rewind snapshots into a project's Git repository? [blocking]
- Affects: chat-parity/transcript.md CP-10, README.md (projects are folders)
- Why it matters: Orca's file rewind (Q-081 C) saves a snapshot per turn as hidden refs inside the folder's own repository (`refs/orca/checkpoints/…`, `src/main/native-chat/checkpoints/`) and cleans them up later. Nothing shows in a normal `git log` or `git status`, but Command Center would be writing into Juan's repositories, which it has never done.
- Options:
  A. Orca's way: hidden refs in the project's repository (named for Command Center), with Orca's clean-up.
  B. Snapshots kept in Command Center's data folder, outside the repository; the project's `.git` is only read.
- Recommendation: A, because it is how Orca's copied code works and nothing appears in Juan's history; B means rewriting Orca's checkpoint code rather than copying it.
- Status: **answered A** (Juan, 2026-12-13, Orca's way): hidden refs in the project's Git repository, named for Command Center, with Orca's clean-up. Needs Git and a Git folder; otherwise only the chat rewinds (chat-parity/transcript.md CP-10).

### Q-093 · Where can Juan choose Full access? [non-blocking]
- Affects: chat-parity/composer.md CP-48, v2/flows/start-in-claude.md (More options), screens/project-context.md (project default), v2/sessions.md rule 26
- Why it matters: Q-079 B adds Full access to the permission picker in the chat. Start in Claude's More options and the project's default (Context tab) also list modes, so Full access could appear there too.
- Options:
  A. Only in the chat's permission picker (where Orca has it), per session.
  B. Also in More options when starting a session.
  C. Also as a project default in the Context tab, so every new session there starts in Full access.
- Recommendation: A, because it is Orca's place and keeps "never asks" a choice made per conversation.
- Status: **answered A** (Juan, 2026-12-13): Full access only in the chat's permission picker, per session.
