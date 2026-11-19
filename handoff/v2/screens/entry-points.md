# Entry points: task card, drawer, Home, toasts, dialogs

- **Artboards:** "App · Where sessions show up", "App · Task drawer with sessions", "App · Session dialogs".
- **Requirements:** `product/v2/flows/start-in-claude.md`, `flows/answer-claude.md`, `flows/switch-view.md`, `sessions.md` rules 1, 5 to 13, 18, 19; TR-036 items 1 and 8; copy C-START, C-ASK, C-TOAST, C-SW, C-NOTE.
- There are no "Open in Claude desktop", "Open a copy in Claude" or "Open in terminal" actions anywhere (TQ-009, TQ-014).

## Task card (TaskCard, unchanged component)
- One button, as v1: Start in Claude, Open conversation, Respond. Waiting with a request: `question` block shows the C-ASK line ("Run `npm test -- --run calc`?"), live line "Waiting for you · 4 min", button **Respond**. Starting: live line "Starting Claude…" (C-START-24). A session stopped while working or waiting: Waiting for you with the reason (C-HLP-10, C-HLP-11, C-CHAT-8 to -11) and **Respond**. Idle sessions show nothing extra.
- Respond opens the session page at the oldest pending card; with nothing pending it opens the session.

## Task drawer (states in "Task drawer with sessions")
1. In progress: accent block "Claude is working. ‹activity›, started N min ago." with **Open conversation** and **Stop**; below it Details, fields, then a definition list (Folder, Permissions, Model, Started). The conversation is not in the drawer.
2. Waiting (permission, question or plan): waiting block "Claude is asking · N min ago", the C-ASK line, **Respond**, caption "Opens the session at the request." No Allow in the drawer.
3. Stopped (was working or waiting): note "Stopped when the background helper was stopped. Respond to continue." and **Respond**.
4. Pending, no conversation: dashed card, **Start in Claude** and **More options**.
5. General task with a conversation: heading "Conversation", one `SessionRow` and the line "Claude can read files and search the web. It can't change anything." No composer in the drawer.
6. Read-only (archived): the same row, footer "This project is archived. Unarchive it to continue."
- Removed from v1: the reply box, Open in Claude, Open a copy, Continue in terminal, "Runs in".

## Home
- Header line: "Claude is waiting for you in ‹n› sessions" (proposed, CR-V2-03). AttentionPanel: rows tagged Permission or Question, `countLabel` "‹n› waiting", **Respond** only. ClaudeWorkingPanel rows open the session. Sessions without a task appear in both (Q-057 = A, assumed) and raise toasts; board, sidebar and project counts stay tasks only.
- Tab order is unchanged from v1 (home.md): banners, Add task, command trigger, waiting items, agenda, working rows, cards.

## Toasts and notifications
- Warning toast "Claude needs an answer in ‹project›" [Respond]; merged "Claude needs answers in ‹n› places" (C-TOAST-1 to C-TOAST-4). One toast at a time, v1 rules. No toast and no OS notification for the session Juan is looking at in the focused window. OS notification: title "Claude needs an answer", body C-NOTE-2.

## Dialogs
- **More options** (C-START-3 to C-START-17): title, description, folder (mono), Prompt (with caption), Permissions (Segmented: Ask, Accept edits, Auto, Plan; the chosen option's caption under it; preselected = the project's mode), Model (Select; first option "Claude Code's default"), Opens in (Segmented: Chat, Terminal, Don't open; caption), Cancel and **Start in Claude** (disabled with "Write a prompt to start." when empty). Every field starts from its default each time.
- **Switch confirm** (C-SW-1 to C-SW-4): alertdialog, Cancel focused, **Stop and switch** (primary, not danger). Two variants: a turn runs, a request waits. No dialog when nothing runs or waits. It does not record "Stopped by you".
- **Quit and stop Claude** (Q-063 = B, assumed): tray menu, app menu and a button in Settings → Machine; confirm "Quit and stop Claude?" with the helper-stop body (C-HLP-7) and the button **Stop and quit**; see `tray-and-quit.md`.
- New session and New conversation: no dialog.
