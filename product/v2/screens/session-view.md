# Session view: chat and terminal (v2)

Status: written 2026-11-18; updated 2026-11-19 for CR-V2-01 and CR-V2-02 and the designer's TR-036 answer (`handoff/v2/screens/session-page.md`); keys updated for TR-037 and CR-V2-08 (DQ-012, Juan: Ctrl+] / Ctrl+[); messages Claude never took added 2026-11-20 for TR-039 and rewritten the same day as Paused messages after Juan's answers (Q-067 D, Q-068 A, Q-069 C); updated the same day for Juan's Q-070 A, Q-071 B, Q-072 A, Q-073 B (a turn Juan starts lifts the pause, Edit on queued rows, Remove all) and TR-040. Product rules only; layout and components come from the designer. The session is a full page at `/sessions/:id` *(DQ-010 A, assumed)*. Requirements: R-CL-50 to R-CL-57; tickets T16.01 to T16.06, T17.02. Copy: `../copy.md`.

## Job
Talk to one Claude session, see what it is doing, answer what it asks, and stop it, in Command Center.

## Entry points
Start in Claude (Chat or Terminal); Open conversation and Respond on a card, the drawer, Home's Waiting for you and "Claude is working on" rows, toasts and OS notifications; a row in a project's session list or the general conversations list; New session / New conversation; the toast "Claude started on …" [Open]. A link to a session reopens it (the URL names the session, as v1's drawer URL names the task).

## What Juan should notice first
Whether Claude needs him (a pending card), then whether it is working, then the latest text.

## Parts, in order of importance
1. **Pending cards** (permission, question, plan; flows/answer-claude.md), **docked above the composer**, outside the scrolling conversation, oldest first, one card per request *(CR-V2-02; DQ-011 A, assumed)*. Always on screen and never under a sticky element (WCAG 2.4.11), so no jump control is needed. The dock takes at most 60% of the window height and scrolls inside when taller. When a card is answered it leaves the dock and its one-line receipt appears in the conversation where the request was made. The conversation's last line reads C-CHAT-21 while a request waits.
2. **Session header**: title (editable, sessions.md rule 29); what it belongs to (task: status badge and a link to the task's drawer; project: project dot and name linking to the board; general: "General"); state; the Chat | Terminal switch (flows/switch-view.md); the menu C-SES-3 (Stop only while working; Open folder opens the folder in Explorer or Finder, R-OS-23; Close closes the view and never stops Claude, sessions.md rule 12).
3. **Conversation** (chat view):
   - Juan's messages; Claude's text streaming in as it arrives (markdown, code blocks with a Copy button, long words wrap, TR-023).
   - Tool activity as short rows in v1's activity wording ("Edited calc.py", "Ran npm test"), grouped and expandable.
   - Claude's thinking hidden by default and available on demand (quiet by default).
   - The result line after each turn (C-CHAT-3, *assumed, pending Q-064*).
   - Error, stopped and cancelled rows (C-CHAT-5 to C-CHAT-11).
   - The divider C-CHAT-4 before history read from an earlier run (resume, switch, migrated v1 or desktop conversations).
   - Updates live; it does not jump while Juan is scrolled up reading, and a C-CHAT-23 "New messages" control takes him to the end.
   - While Claude works, the last line reads C-CHAT-22.
4. **Composer**: multi-line input (C-CHAT-12; hint C-CHAT-13 when idle, C-CHAT-19 while Claude works, C-CHAT-20 while a request waits); Send when idle, **Stop** and **Queue message** while Claude works (C-CHAT-14, CR-V2-01); the permission-mode pill (Ask, Accept edits, Auto, Plan; C-SES-10 for read-only); the model pill.
   - A message sent while Claude works or while a request waits is **queued**: it shows directly above the input box, tagged C-CHAT-2, oldest first, and goes to Claude when the turn ends (or the request is answered), in order (R-CL-57). Juan can **Edit** or **Remove** a queued message until Claude takes it (Q-071 B, Juan; section "Editing a queued message"). Once Claude takes it, it moves into the conversation as Juan's message *(CR-V2-02)*. When Stop, an error, a usage limit, a failed send, a crash or an archive stops the queue, the messages still waiting turn **Paused** (section "Paused messages").
   - Mode and model changes apply at once, without interrupting the turn (T16.06).
   - Disabled with a visible reason (TR-024): C-CHAT-15 (helper unreachable), C-CHAT-16 (folder missing, with Change folder), C-SES-11 (archived), C-CHAT-17 (switching). An empty message cannot be sent; Send is disabled with no reason text needed (v1 reply box rule).
   - The typed text survives closing and reopening the view during the same app run.
5. **Terminal view** (instead of 1, 3 and 4): Claude Code's own screen. Colours follow the light or dark theme *(DQ-013 A, assumed)*. **Ctrl+]** and **Ctrl+[** (Cmd on macOS) move focus out of the terminal to the next or previous area (section "Moving between areas"; hint C-TERM-1 in the pane's bar; accessible name C-TERM-4, description C-TERM-5; WCAG 2.1.2; DQ-012, Juan). Escape and every other key go to Claude Code. Ctrl+[ no longer reaches Claude Code as Escape (it sends the same byte); the Escape key itself is unaffected. A request waiting in the terminal is answered in the terminal; no card shows there. Copy and paste work with the platform's keys. States: Claude exited (C-TERM-2, Start again continues the conversation), reconnecting (C-TERM-3).

## Paused messages (TR-039; Q-067 D, Q-068 A, Q-069 C, Q-070 A, Q-072 A, Q-073 B, Juan, 2026-11-20; Orca's way)
A queued message is one Juan wrote that Claude has not read yet. When something stops the queue before Claude reads it, the message is **Paused**: it never reads as sent, it never keeps the "Queued" tag, and Claude never starts on it by itself. It goes to Claude only after Juan acts: Send on it, Resume, or a turn Juan starts himself (Q-070 A, below).

**When the queue pauses** (Q-069 C)
- The turn ends by **Stop** (C-CHAT-8), with an **error** (C-CHAT-6) or at a **usage limit** (C-CHAT-7).
- **Stop and switch** in the chat ⇄ terminal confirm (flows/switch-view.md): it stops the turn or cancels the request, so it pauses the queue like Stop (TR-040 item 2). The paused messages show when Juan is back in the chat view.
- A queued message **fails to send** (Claude never got it; the case C-CHAT-5 covers for a typed message).
- **Claude's process dies** (C-CHAT-6) or the **project is archived** (C-CHAT-11).
- At that moment every message still waiting in the queue turns Paused, in the order Juan wrote it. Claude does not start on any of them by itself (Q-069 C). This changes the built behaviour (T15.04 `onTurnEnded`, which sends the next queued message after any turn end) and the tech lead's "Not sent" state (T15.06, T16.02 AC 6b).
- When the background helper is stopped or restarts (C-CHAT-9, C-CHAT-10), queued and paused messages are lost, without a word (Q-072 A, Q-068 A, Juan): they live in the helper, and nothing is kept on disk.
- The queue keeps moving on its own after a turn that finished normally and after a request Juan answered, as before (R-CL-57).
- Not pauses: closing the view and the 10-minute process close. Queued messages keep "Queued" there (the 10-minute close never runs while a message is Queued; it may run while only Paused messages are left, and they stay). An idle switch to the terminal has no queue to pause; paused messages already there stay Paused.

**When the pause lifts** (Q-070 A, Juan, Orca's way)
- Any turn Juan starts in the chat lifts the pause: a message from the message box, Send on one paused message, or Resume. The pause lifts when Claude gets the message (the turn starts), not when Juan presses the button: if that send fails (C-CHAT-5 or C-CHAT-29), nothing changes and every paused message stays Paused.
- When it lifts, the paused messages Juan did not just send turn "Queued" at once, in the order Juan wrote them, ahead of any message queued after them; the line C-CHAT-26 with Resume and Remove all goes. C-CHAT-34 is announced once (not after Resume, which Juan pressed for exactly this).
- They then go to Claude like any queued message: when that turn ends normally (or a request is answered), the oldest goes, one per turn. If a later turn ends by Stop, an error, a usage limit or a failed send, the ones still waiting turn Paused again.
- So paused messages exist only while no turn runs in the chat and no request waits (and on an archived project's session).
- A turn typed in the terminal view does not lift the pause; they stay Paused until a turn starts in the chat *(assumed, pending Q-074)*.
- Answering a pending card is not a new turn; but no card can wait while messages are paused (a pause always ends the turn).

**How it shows**
- Paused messages stay where they were, directly above the message box, oldest first. They do not move into the conversation, because Claude never saw them. Messages Juan queues later are added below them, tagged "Queued".
- Each paused row's tag reads **Paused** (C-CHAT-24) instead of "Queued", in the warning style, with the word always shown.
- One line above the paused rows (C-CHAT-26) says Claude has not read them and that they go after Juan's next message, with **Resume** (C-CHAT-27) and **Remove all** (C-CHAT-31) at its end, Resume first. It is shown once for the group. The stopped, error or usage-limit row in the conversation keeps its own text (C-CHAT-5 to C-CHAT-11); nothing is added to it, and C-CHAT-7 still says Claude "doesn't retry on its own".
- Each paused row has **Send**, **Edit** and **Remove** (C-CHAT-25). Long text wraps; the text can be selected and copied with the platform keys.
- A paused message whose own send failed shows C-CHAT-29 under its text until it is sent, edited or removed.
- No count anywhere else: the task's status, Home, the sidebar and the tray do not change because of a paused message (the session already shows why it stopped).
- When no paused row is left, the line, Resume and Remove all go.

**What Juan can do**
- **Send** (one message): the message goes now, appears in the conversation as Juan's message and starts a turn in the same conversation. That lifts the pause (Q-070 A): the other paused rows turn "Queued" and follow it in the order Juan wrote them, one per turn. (Paused rows exist only while Claude is idle, so Send never has to queue; if a turn has started in the meantime, the message joins the queue at the end of the formerly paused messages.)
- **Resume** (all of them): the oldest paused message goes now and the rest turn "Queued" behind it, ahead of any message queued after them; they go to Claude one per turn. From then on they are ordinary queued messages: if a later turn ends by Stop, an error, a usage limit or a failed send, the ones still waiting turn Paused again.
- **A message from the message box** while paused rows exist: it goes now and starts a turn, and the paused rows turn "Queued" behind it (Q-070 A). Messages Juan wrote before a Stop can therefore follow a correction that replaced them; Remove all or Remove first if they should not go.
- **Edit**: the row's text opens in place in an edit box (label C-CHAT-28, focus at the end of the text), with **Save** and **Cancel** instead of Send, Edit and Remove. Enter saves, Shift+Enter adds a line, Escape cancels (it never closes the page). Save is disabled while the box is empty or only spaces, with no reason text (the message box rule); Remove is the way to drop a message. Save replaces the text and the message stays in the same place; it does not send. Cancel keeps the old text. One row is edited at a time, among paused and queued rows together: while a row is open, the other rows' Edit, Resume and Remove all are disabled with C-CHAT-30; the other rows' Send and Remove still work. An unsaved edit survives closing and reopening the page in the same app run, like the typed text in the message box. If the pause lifts while a paused row is open (Juan sends from the message box), that row turns "Queued" and is held as below.
- **Remove**: the row goes, with no confirm and no undo, like Remove on a queued message.
- **Remove all** (Q-073 B, Juan, Orca's way): every paused row goes at once, with no confirm and no undo; Queued rows below them stay. C-CHAT-32 is announced once and focus goes to the message box. Disabled with C-CHAT-30 while a row is being edited, so an open edit is never thrown away by it.
- None of these touches what Juan has typed in the message box.
- A press that is on its way (Send, Resume, Save, Remove, Remove all) disables that control until it settles, so a double press never sends twice.
- **A send that fails** (Claude never got it): the message stays (or goes back) in its place, Paused, with C-CHAT-29; on Resume, it and every message after it stay Paused and none of them is sent. Send on that row tries again.
- **Usage limit**: *changed 2026-12-13 (Q-082 B, Juan, reversing the rule written here from Q-069 C that Command Center never sends at a time of its own choosing).* At the reset Command Center sends Orca's continue prompt once, unless Juan pressed "Don't continue at ‹time›" or turned auto-continue off in Settings (`../../chat-parity/usage-mcp-session.md` CP-75). Paused messages are never sent by it: the continue turn is not one Juan started, so they stay Paused. Send and Resume stay available during the limit. If Juan presses one (or sends from the message box) before the limit resets, Claude starts the turn, the message appears in the conversation, the turn ends with C-CHAT-7 again and the messages after it turn Paused again.

## Editing a queued message (Q-071 B, Juan, 2026-11-20; Orca's way)
- Each queued row has **Edit** and **Remove** (C-CHAT-2). Edit works exactly as on a paused row (edit box, C-CHAT-28 with the queued name, Save, Cancel, Enter, Shift+Enter, Escape, Save disabled while blank, one row at a time, C-CHAT-30 on the others).
- **The hold:** while a queued row's edit box is open, Claude does not take that message. When its turn comes (the turn ends normally or a request is answered and it is next), the queue waits at it: it and every message after it stay "Queued" and Claude stays idle; messages ahead of it go as usual. Order never changes.
- **Save** puts the new text back in the same place, and the queue goes on at once: if Claude is idle and the message is next, it goes now with the new text. **Cancel** does the same with the old text.
- If the queue pauses while the edit is open (Stop, an error, a usage limit, an archive), the row turns "Paused" with the box still open (on archive the box closes, as for paused rows); Save then keeps it Paused.
- **Too late:** if Claude took the message before the hold began (Edit pressed as the turn ended), no edit box opens; the message is in the conversation, C-CHAT-33 is announced once and shown briefly beside the queue, and focus goes to the message box.
- **Leaving the page with the edit open** *(assumed, pending Q-075; Orca's way)*: the hold ends when the page or window that shows the edit box closes (Orca keeps the hold alive only while the editor is on screen and lets it lapse within 2 minutes; the bound here is the same 2 minutes). The message then goes on its turn with its saved text. The unsaved text comes back in the edit box when Juan reopens the page in the same app run, if the message is still queued or paused; if Claude took it, the unsaved text is dropped without a word.
- While the hold keeps Claude idle, the 10-minute close does not run (a Queued message exists) and nothing else on screen changes: the task stays In progress.

**When the actions are not available**
| Situation | Paused rows (and Queued rows' Edit and Remove) |
| --- | --- |
| Helper unreachable | Shown; Send, Edit, Remove, Resume and Remove all disabled with the composer's reason C-CHAT-15 (the queue lives in the helper). An open edit keeps its text; Save is disabled with C-CHAT-15. |
| Folder missing | Shown; Send and Resume disabled with C-CHAT-16; Edit, Remove and Remove all work. |
| Switching chat ⇄ terminal | Shown; Send and Resume disabled with C-CHAT-17 until the switch ends; Edit, Remove and Remove all work. |
| A row is being edited | Resume, Remove all and the other rows' Edit disabled with C-CHAT-30. |
| Archived project | Shown, read-only: no Send, Edit, Remove, Resume or Remove all; the text can still be selected. An open edit closes and keeps the old text. After Unarchive (same helper run), the buttons come back. They keep the helper running like any paused message (TR-040 item 1). |
| Terminal view | Not shown (the terminal has no queue). They are still there when Juan switches back to the chat view. |

**How long they stay** (Q-068 A, Q-072 A, Juan): until Juan sends or removes them, or the background helper stops. Nothing is saved to disk. Closing the window and Quit keep them (Claude keeps running, sessions.md rule 14); Quit and stop Claude, Stop background helper, a helper restart and a computer restart lose them, and nothing tells Juan. The helper does not exit on its own while a paused message exists, an archived project's included (TR-040 item 1: they are read-only until Unarchive, so they keep the helper up until Juan unarchives and sends or removes them, or stops the helper).

**Screen readers**
- Each paused row is a group named "Paused: " plus the message's first 60 characters (cut with "…"); each queued row is a group named "Queued: " plus the same (C-CHAT-2). Send, Edit and Remove inside it keep their short names, so the group name tells which message they act on. When a row changes between Queued and Paused, its group name changes with it.
- Resume's and Remove all's accessible names say how many messages they act on (C-CHAT-27, C-CHAT-31) and start with the visible words (WCAG 2.5.3, label in name).
- The edit box's accessible name is "Edit paused message" or "Edit queued message", after the row's tag when the box opens; its key hint (C-CHAT-28) is its accessible description. Nothing is announced when the hold makes the queue wait (Juan is in the box).
- When the queue pauses, C-CHAT-26 is announced once, politely, after the stopped, error or usage-limit row. When a turn Juan starts lifts the pause, C-CHAT-34 is announced once. Remove all announces C-CHAT-32 once. A failed send announces C-CHAT-29 once; Edit pressed too late announces C-CHAT-33 once. Nothing is announced again when the page is reopened.
- Focus: if focus was on a queued row that turns Paused (or a paused row that turns Queued), it stays on that row. After Send or Remove, focus goes to the next row's first button (Send on a paused row, Edit on a queued row), or to the message box when none is left. After Resume and Remove all, focus goes to the message box. Edit moves focus into the edit box; Save and Cancel return it to that row's Edit; if Save lets the message go at once (Claude idle, it was next), focus goes to the next row's first button or to the message box.
- Text, tag and buttons meet WCAG 2.2 AA contrast in both themes; every button is a 44 px target.

## Moving between areas (DQ-012, Juan; areas *DQ-016 A, assumed*; CR-V2-08)
- **Ctrl+]** moves focus to the next area, **Ctrl+[** to the previous one (Cmd+] and Cmd+[ on macOS). Matched by the physical key, so they work on layouts where a bracket needs AltGr; the labels shown follow the layout. Both wrap (last to first, first to last).
- They work anywhere on the session page, inside the terminal and inside the message box included, except while a dialog is open (the dialog keeps its own focus trap).
- **Chat view areas, in order:** Header (lands on the View switch), Messages (the conversation log), Requests (only while a card waits; lands on the oldest card's heading, as Respond does), Message box (the input).
- **Terminal view areas, in order:** Header (the View switch), Terminal.
- An area with nothing focusable is skipped: on an archived project's session (no switch, composer disabled) the Header lands on its first link and the Message box is skipped.
- Tab and Shift+Tab are unchanged everywhere outside the terminal; inside the terminal they go to Claude Code.

## States of the whole view
| State | What shows |
| --- | --- |
| Loading (opening an existing session) | Header at once; the conversation shows a loading state until history arrives (under 2 s normally). |
| New, empty | Header with C-SES-7, empty conversation, composer focused. For a task, the prompt is already sent (flows/start-in-claude.md). |
| Working | "Claude is working" indicator (no continuous animation under reduced motion; Q-048 spirit: nothing moves for long), streaming text, Stop. |
| Waiting | Pending card(s) docked above the composer; last line C-CHAT-21; composer still usable with hint C-CHAT-20 (a typed message is queued until the card is answered). |
| Idle | Result line; composer ready. |
| Stopped | Stopped row with its reason; composer ready ("send a message to continue"). |
| Error | Error row; Try again only when Claude never got the message. |
| Paused messages | Only while no turn runs: messages Claude never took stay above the message box tagged "Paused" with Send, Edit and Remove, under C-CHAT-26 with Resume and Remove all (section "Paused messages"). |
| Queued message held by an open edit | Claude idle after a turn, the edited row and the ones after it tagged "Queued"; they go when Juan saves or cancels (section "Editing a queued message"). |
| Helper unreachable | Reconnecting banner (C-HLP-15); composer and card buttons disabled with C-CHAT-15; history stays visible. |
| Read-only (archived project) | History only; composer disabled with C-SES-11; no switch, Stop or card buttons. |
| Transcript gone | C-CHAT-18. |
| Overflow | Very long conversations load the most recent part first, with older turns loaded on scroll; a 100,000-character message still renders and scrolls. |
| Light and dark | Both, from the design system tokens; the terminal palette too. |

## Narrow width (360 px)
The conversation and composer fill the width; the header keeps the title (one line, cut with "…"), state and the switch; the menu holds the rest. Cards stack their buttons. The terminal scrolls sideways inside its own frame; the page never does.

## Exits
Close (back to the page Juan came from, focus returns to the element that opened the session; with no earlier page in the app, to the owner: the task's board with its drawer open, the project's Claude sessions tab, or General conversations); the task, project or General conversations link in the header; the browser-style Back; the sidebar. Escape never closes the page or stops anything.

## Accessibility
- The conversation is a `log` (polite). Streaming text is not announced word by word; a finished Claude message is announced once.
- New pending cards are announced once (flows/answer-claude.md).
- The composer has a visible label or an accessible name "Message Claude"; Send and Stop have text names.
- Focus order: header (links, title, switch, menu), conversation, docked cards, composer (paused line, Resume and Remove all, paused rows, queued rows, box, pills, Stop, Queue message or Send). Respond lands on the oldest docked card's heading (flows/answer-claude.md).
- A new request is announced once with the card's heading (C-PERM-1 to C-PERM-4, C-Q-0, C-PLAN-1), not while Juan is typing.
- The terminal's keys are shown in the pane (C-TERM-1) and in its accessible description (C-TERM-5); its accessible name is C-TERM-4.
- Ctrl+] / Ctrl+[ give keyboard users a two-key path between the conversation, a waiting card and the message box; the screen reader announces the newly focused element.
- 44 px targets; WCAG 2.2 AA contrast in both themes, including terminal colours on its background.

## Acceptance criteria
1. Given Claude is streaming and Juan has scrolled up, then the view does not jump, and a "New messages" control appears.
2. Given a permission card pending while Juan has scrolled up to the top of a long conversation, then the card is fully visible above the composer without scrolling, and no part of it is covered (negative: no jump control is needed).
3. Given Juan presses Queue message while Claude works, then the message shows above the input box tagged "Queued" with Edit and Remove, Claude gets it after the current turn, and Remove takes it out before that.
4. Given Juan picks Plan in the mode pill during a turn, then the turn continues and the next step follows Plan mode (T16.06).
5. Given the helper is unreachable, then Send and every card button are disabled and show "Can't send right now: Command Center is reconnecting to its background helper."
6. Given an archived project's session, then the composer is disabled with "This project is archived. Unarchive it to continue." and no switch or Stop shows (negative).
7. Given Close while Claude works, then the view closes, focus returns to what opened it, and Claude keeps working (negative: no stop).
8. Given the terminal has focus on Windows, when Juan presses Ctrl+], then focus moves to the View switch (wrapping), and Ctrl+[ does the same; Claude Code receives neither key (negative). On macOS the same holds for Cmd+] and Cmd+[.
9. Given 360 px width, then the page does not scroll sideways (negative).
10. Given reduced motion, then the working indicator does not animate continuously.
11. Given a request waits, then the composer hint reads "Answer the request above first, or your message waits in the queue." and the conversation's last line reads "Waiting for you".
12. Given a question card with 4 questions on a 700 px tall window, then the dock is at most 420 px tall and scrolls inside; the conversation stays visible above it.
13. Given the chat view with a permission card waiting and focus in the message box, when Juan presses Ctrl+], then focus goes to the View switch; Ctrl+] again goes to the conversation, again to the card's heading, again to the message box. Given no card waits, then the cycle is Header, Messages, Message box (negative: no empty Requests stop).
14. Given the terminal has focus, when Juan presses the Escape key, then Claude Code receives Escape and focus stays in the terminal (negative).
15. Given a dialog is open on the session page, when Juan presses Ctrl+], then focus stays in the dialog (negative).
16. Given the terminal pane, then its bar reads "Ctrl+] or Ctrl+[ moves focus out of the terminal" on Windows and "Cmd+] or Cmd+[ moves focus out of the terminal" on macOS, and a screen reader reads its name "Terminal input and output" and the description C-TERM-5.
17. Given Claude works with two queued messages, when its process dies, then both stay above the message box in the same order, each tagged "Paused" with Send, Edit and Remove, under the line "Claude hasn't read these 2 messages yet. They go in order after your next message, or press Resume." with Resume and Remove all, and neither appears in the conversation as sent (negative).
18. Given Claude works with one queued message, when Juan presses Stop, then the session shows "Stopped by you. Send a message to continue.", the message turns "Paused", and Claude does not start on it (negative).
19. Given a turn ends with an error or at a usage limit while a message is queued, then the message turns "Paused" and is not sent (negative: not sent into the limit again); when the limit resets, nothing is sent either (negative).
20. Given paused messages and nothing pressed on them, when 10 minutes pass, or Juan closes and reopens the page, then none is ever delivered to Claude (negative: no automatic send).
21. Given two paused messages A and B and Claude idle, when Juan presses Send on B, then B appears in the conversation as Juan's message, Claude starts a turn in the same conversation, A turns "Queued" with Edit and Remove, the paused line, Resume and Remove all go, the text in the message box is unchanged, and Claude gets A when B's turn ends normally (Q-070 A).
22. Given two paused messages A and B and Claude idle, when Juan sends a message C from the message box, then C starts a turn, A and B turn "Queued", a screen reader announces "Your paused messages go to Claude after this turn.", and Claude gets A, then B, one per turn, after C's turn ends normally; if C's turn ends by Stop, A and B turn "Paused" again and neither is sent (negative).
23. Given three paused messages A, B, C (oldest first), a message D queued after them and Claude idle, when Juan presses Resume, then A goes now, B and C turn "Queued", and Claude gets B, C, then D, one per turn, in that order; focus goes to the message box.
24. Given Resume sent A and B and C are queued, when Juan presses Stop during A's turn, then B and C turn "Paused" again and Resume shows again.
25. Given a paused message, when Juan presses Edit, changes the text and presses Enter, then the row shows the new text, stays "Paused" in the same place, is not sent (negative), and focus returns to its Edit button; when Juan presses Edit and then Escape, the old text stays and the page does not close (negative).
26. Given a paused message being edited, then Save is disabled while the box is empty or only spaces, and Resume, Remove all and the other rows' Edit are disabled with "Save or cancel your edit first."
27. Given a paused message, when Juan presses Remove, then the row goes without a confirm, focus moves to the next paused row's Send or to the message box, and the message is never sent (negative).
28. Given Resume and the first message fails to send, then it stays "Paused" with "Couldn't send: ‹reason›. Press Send to try again." under it, and none of the messages after it is sent (negative).
29. Given paused rows and the helper unreachable, then Send, Edit, Remove, Resume and Remove all are disabled with "Can't send right now: Command Center is reconnecting to its background helper."
30. Given the project is archived with a paused message, then the row shows without Send, Edit, Remove, Resume or Remove all (negative); after Unarchive, they come back; while it is archived, the helper does not exit on its own (TR-040 item 1).
31. Given a screen reader, when the queue pauses, then it announces the C-CHAT-26 line once; on a paused row it reads "Paused: " and the start of the message before Send, Edit and Remove; Resume reads "Resume: send 3 paused messages in order" and Remove all reads "Remove all: remove 3 paused messages" when three are paused.
32. Given Juan double-presses Send, Resume or Remove all, then each message goes to Claude once, or is removed once (negative: never twice).
33. Given paused messages, when Juan closes the window or quits (the helper keeps running) and opens Command Center again, then the paused messages are still there; after Quit and stop Claude, Stop background helper or a helper restart they are gone, and nothing says so (Q-072 A).
34. Given three paused messages and one message queued after them, when Juan presses Remove all, then the three paused rows go with no confirm, the queued one stays "Queued", a screen reader announces "Removed 3 paused messages.", focus goes to the message box, and none of the three is ever sent (negative: no undo, nothing sent).
35. Given Claude works with queued messages A and B (A first), when Juan presses Edit on A and the turn ends normally while the box is open, then Claude takes neither A nor B (negative) and stays idle; when Juan changes the text and presses Enter, then A goes now with the new text, B stays "Queued" behind it, and focus goes to B's Edit.
36. Given queued messages A and B, when Juan presses Edit on B and the turn ends normally, then A goes to Claude as usual and B waits held; Cancel keeps B's old text and B goes after A's turn ends.
37. Given a queued message being edited, when Juan presses Stop, then the row turns "Paused", the edit box stays open with its text, and Save keeps the message Paused and does not send it (negative).
38. Given Juan presses Edit on a queued message at the moment Claude takes it, then no edit box opens, the message shows in the conversation, "Claude already has this message." is announced, and focus goes to the message box (negative: no edit of a message Claude already read).
39. *(Assumed, pending Q-075.)* Given a queued message being edited, when Juan closes the page and the turn ahead ends, then within 2 minutes the message goes to Claude with its saved text (negative: the queue does not wait for Juan indefinitely).
40. Given paused messages, when Juan switches to the terminal and types a turn there, then the paused messages are still "Paused" when he switches back to the chat (negative: nothing sent; *assumed, pending Q-074*).
41. Given Claude works with a queued message, when Juan switches to the terminal and confirms Stop and switch, then the message is "Paused" when Juan switches back to the chat, and Claude did not get it (negative; TR-040 item 2).

## Priority
Must. Within "Paused messages": the Paused tag, the line, never sending on their own, lifting the pause on Juan's next turn, Send, Resume and Remove are Must; Edit (paused and queued rows, with the hold) and Remove all are Should (without Edit Juan copies the text into the message box, sends it and removes the old one; without Remove all he removes each row).

## Open questions
Q-064 (result line, A assumed). Q-067 D, Q-068 A, Q-069 C, Q-070 A, Q-071 B, Q-072 A and Q-073 B answered by Juan (Paused messages). Open, written with the recommendation: Q-074 (a turn typed in the terminal does not lift the pause, A assumed), Q-075 (the hold ends when the page closes, A assumed). Designer's: DQ-010 (full page), DQ-011 (docked cards), DQ-013 (terminal theme), DQ-016 (areas), all A assumed; DQ-012 answered by Juan (Ctrl+] / Ctrl+[). These were numbered DQ-006 to DQ-009 before 2026-11-19.
