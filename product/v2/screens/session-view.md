# Session view: chat and terminal (v2)

Status: written 2026-11-18; updated 2026-11-19 for CR-V2-01 and CR-V2-02 and the designer's TR-036 answer (`handoff/v2/screens/session-page.md`); keys updated for TR-037 and CR-V2-08 (DQ-012, Juan: Ctrl+] / Ctrl+[). Product rules only; layout and components come from the designer. The session is a full page at `/sessions/:id` *(DQ-010 A, assumed)*. Requirements: R-CL-50 to R-CL-57; tickets T16.01 to T16.06, T17.02. Copy: `../copy.md`.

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
   - A message sent while Claude works or while a request waits is **queued**: it shows directly above the input box, tagged C-CHAT-2, oldest first, and goes to Claude when the turn ends (or the request is answered), in order (R-CL-57). Juan can Remove a queued message until Claude takes it; it cannot be edited (Could). Once Claude takes it, it moves into the conversation as Juan's message *(CR-V2-02)*.
   - Mode and model changes apply at once, without interrupting the turn (T16.06).
   - Disabled with a visible reason (TR-024): C-CHAT-15 (helper unreachable), C-CHAT-16 (folder missing, with Change folder), C-SES-11 (archived), C-CHAT-17 (switching). An empty message cannot be sent; Send is disabled with no reason text needed (v1 reply box rule).
   - The typed text survives closing and reopening the view during the same app run.
5. **Terminal view** (instead of 1, 3 and 4): Claude Code's own screen. Colours follow the light or dark theme *(DQ-013 A, assumed)*. **Ctrl+]** and **Ctrl+[** (Cmd on macOS) move focus out of the terminal to the next or previous area (section "Moving between areas"; hint C-TERM-1 in the pane's bar; accessible name C-TERM-4, description C-TERM-5; WCAG 2.1.2; DQ-012, Juan). Escape and every other key go to Claude Code. Ctrl+[ no longer reaches Claude Code as Escape (it sends the same byte); the Escape key itself is unaffected. A request waiting in the terminal is answered in the terminal; no card shows there. Copy and paste work with the platform's keys. States: Claude exited (C-TERM-2, Start again continues the conversation), reconnecting (C-TERM-3).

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
- Focus order: header (links, title, switch, menu), conversation, docked cards, composer (queued rows, box, pills, Stop, Queue message or Send). Respond lands on the oldest docked card's heading (flows/answer-claude.md).
- A new request is announced once with the card's heading (C-PERM-1 to C-PERM-4, C-Q-0, C-PLAN-1), not while Juan is typing.
- The terminal's keys are shown in the pane (C-TERM-1) and in its accessible description (C-TERM-5); its accessible name is C-TERM-4.
- Ctrl+] / Ctrl+[ give keyboard users a two-key path between the conversation, a waiting card and the message box; the screen reader announces the newly focused element.
- 44 px targets; WCAG 2.2 AA contrast in both themes, including terminal colours on its background.

## Acceptance criteria
1. Given Claude is streaming and Juan has scrolled up, then the view does not jump, and a "New messages" control appears.
2. Given a permission card pending while Juan has scrolled up to the top of a long conversation, then the card is fully visible above the composer without scrolling, and no part of it is covered (negative: no jump control is needed).
3. Given Juan presses Queue message while Claude works, then the message shows above the input box tagged "Queued", Claude gets it after the current turn, and Remove takes it out before that.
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

## Priority
Must.

## Open questions
Q-064 (result line, A assumed). Designer's: DQ-010 (full page), DQ-011 (docked cards), DQ-013 (terminal theme), DQ-016 (areas), all A assumed; DQ-012 answered by Juan (Ctrl+] / Ctrl+[). These were numbered DQ-006 to DQ-009 before 2026-11-19.
