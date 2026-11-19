# Project sessions and general conversations (v2)

Status: written 2026-11-18 for TR-035 item 2. **Blocked by Q-055** (where a project's sessions are listed), **Q-056** (what a general conversation is) and **Q-057** (whether they show on Home). Non-blocking: Q-060 (turn into a task), Q-061 (delete). Replaces `../../flows/general-task-conversation.md` when v2 starts. Requirements: R-CL-15 (partly, v2), R-CL-41, R-CL-54; tickets T16.05, T18.02.

As Juan, I want to ask Claude about a project's folder without making a task first, so that quick questions and exploring don't clutter the board.

## A. A project session
### Trigger
**New session** (C-SES-5) where the project lists its sessions (Q-055), or the command bar "new session in ‹project›" (Should; extends Q-020's command list).

### Steps
1. Juan presses New session. → The app checks the folder (R-OS-10); missing: C-START-19, nothing starts. Otherwise an empty session opens in Chat, titled C-SES-7, with the project's permission mode and the default model; focus in the composer. Nothing runs yet and nothing is listed yet.
2. Juan sends the first message. → Claude starts in the project folder. The session is listed in the project's list, titled from the first line (sessions.md rule 29), state Working.
3. → It works, waits and finishes like any session (flows/answer-claude.md), but it never moves a task or changes a count (sessions.md rule 3).
4. Leaving an empty session (no message sent) discards it: it is never listed.

### The project's session list
- Shows: title, state word (C-SES-1) with the matching LiveDot, last activity (C-SES-2), and the view it last used (Chat or Terminal) as an icon with a text label.
- Order: sessions waiting for Juan first, then working, then the rest by last activity, newest first.
- Shows the newest 20, then C-SES-9 "Show older (‹N›)" (same pattern as the Done lane, Q-005).
- Click or Enter on a row opens the session in its saved view.
- Empty: C-SES-8 with New session.
- Archived project: the list is read-only, no New session; rows still open read-only (sessions.md rule 22).
- Sessions of tasks are not repeated here; they are reached from their cards.
- Turning a session into a task: not in v2, *assumed, pending Q-060*.
- Removing a session: *assumed, pending Q-061*: **Delete session** in the session header menu removes it from the list with an Undo toast ("Deleted ‹title›" [Undo], v1 Q-047 timing); Claude's own conversation file stays on disk. A working or waiting session is stopped first.

## B. A general conversation
What it is depends on Q-056. Written with the recommendation (**both**), *assumed*:
- **On a general task** (v1, kept): **Talk to Claude about this** in the drawer opens the session prefilled with the title and details, editable before sending (SPEC). It is the task's one session (sessions.md rule 1). The task's status does not change from it (Q-022). Existing v1 conversations keep their messages and continue in the same conversation (T18.02).
- **Free-standing**: **New conversation** (C-SES-6) from a General entry in the sidebar (placement by the designer, TR-036 item 8) opens an empty session in the conversations folder. Listed like project sessions (same order, 20 then Show older, same states). The command bar's "talk to Claude about …" keeps creating a general task and its conversation (v1 Q-020), so the board still shows it.
- Both are read-only: Claude can read files and search the web (R-CL-41); the mode pill shows C-SES-10 and cannot change; Terminal is offered and is just as read-only.
- "Continue in terminal" (v1) becomes the Chat | Terminal switch (TQ-014 = A).

## Failures
| What fails | What Juan sees |
| --- | --- |
| Folder missing (project) | C-START-19 with Change folder; the session is not created. |
| Claude can't start | The first message shows C-CHAT-5 with Try again; the typed text is kept. |
| Rename refused because the record changed elsewhere (409) | The typed title stays in the field with "Couldn't save: ‹reason›. Your change is still here; try again." (CR-010). |
| An old general conversation has no transcript | Saved v1 messages show read-only with C-CHAT-18; a new message starts a fresh conversation (T18.02 AC 3). |

## Acceptance criteria
1. Given a project, when Juan presses New session and sends "What does this folder do?", then Claude runs in the project's folder and the session appears at the top of the project's list titled "What does this folder do?".
2. Given New session pressed and left without sending, then no session is listed (negative).
3. Given a project session waits for permission, then it is first in the list with "Waiting for you", and no task, board, sidebar count or project card changes (negative).
4. Given 25 sessions, then 20 show with "Show older (5)".
5. Given an archived project, then its list has no New session and an opened session's composer is disabled with "This project is archived. Unarchive it to continue."
6. Given a general conversation asked to edit a file, then Claude cannot, because only reading and web tools are allowed (negative).
7. Given a v1 general task conversation, when Juan opens it, then its earlier messages show and his next message continues the same conversation.
8. Given Juan renames a session to "Explore auth", then the list and header show it after a reload.
9. Given a general task with a conversation is moved into a project, then the conversation keeps working (TQ-004).

## Accessibility
The list is a list of links (or a table with one link per row), each named "‹title›, ‹state›, ‹last activity›". New session is a button with a visible label. State words are text, not only dots. 44 px rows on touch widths. At 360 px the list is one column and keeps title and state visible.

## Priority
Must (project sessions, general conversations on general tasks). Should: free-standing general conversations (pending Q-056), command bar "new session". Won't for v2: turning a session into a task (pending Q-060).

## Open questions
Q-055, Q-056, Q-057 (blocking); Q-060, Q-061.
