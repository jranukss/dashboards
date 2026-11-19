# Session lists: project tab, General conversations, sidebar

- **Artboards:** "App · Project · Claude sessions tab", "App · General conversations", "App · Where sessions show up" (sidebar).
- **Requirements:** `product/v2/flows/project-and-general-sessions.md` (AC 1 to 9), `sessions.md` rules 3, 22; Q-055 = C, Q-056 = A (assumed); copy C-SES-1 to C-SES-9.

## Project page: tab "Claude sessions"
1. AppShell, Sidebar (project active), PageHeader as the Board and Context tabs (project mark, folder path; Add task and Archive project).
2. `Tabs` link variant: Board (open tasks), Context, **Claude sessions** (count = sessions waiting for you, named "waiting for you"; no count when none).
3. Row: "1 waiting for you · 1 working" with a `LiveDot` and **New session** (primary).
4. Card "Claude sessions": `SessionRow` list, in this order: waiting for you, working, then the rest by last activity, newest first. 20 rows, then "Show older (N)". Each row: title, project, last line, state, last-active time, view (Chat or Terminal) as icon and word. Sessions of tasks are not repeated here.
5. Empty: EmptyState, title "No Claude sessions in this project yet.", text "Start one to ask Claude about this folder without making a task.", **New session**.
- New session opens an empty session in Chat at once (no dialog), titled "New session", composer focused; leaving it empty discards it.
- Archived project: the tab is read-only, no New session; rows open read-only.
- Data: sessions of the project with no task: id, title, state, last line (activity, question or last text), last activity time, last view.
- Keyboard: tab, New session, rows (one link each). A row's name reads "title, project, state, line, time, view".
- 360px: rows stack (state, time and view under the text).

## General conversations (sidebar item)
- Sidebar item "General conversations" (chat icon) under General tasks; no count.
- Page: PageHeader with **New conversation** and the line "Claude can read files and search the web here. It can't change anything." (C-SES-10 wording for the page); one card, same list rules as the project tab, caption "Conversations of general tasks are on their cards".
- A conversation opens read-only: the composer shows the fixed **Read-only** tag instead of the permission pill.
- Empty state: reuse the project empty state with "General" wording from the product owner (not drawn; CR-V2-01 asks for it).

## Sidebar
- Items: Home, Due dates, General tasks, General conversations, Notebooks, Projects, New project, Archived projects, Settings. No Sessions page of its own.
- Status lines (existing component): "Claude Code ‹version› found" and **"Background helper: ‹n› working"** (links to Settings → Machine). Visibility of system status: the helper is a hidden process, so its state shows where Juan already looks.

## States
| State | Trigger |
| --- | --- |
| Loading | list not loaded: three skeleton rows |
| Empty | no sessions |
| Waiting first | any session waiting for Juan |
| Overflow | more than 20: "Show older (N)" |
| Read-only | archived project |
