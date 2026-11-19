# Session view: chat and terminal (v2)

Status: written 2026-11-18. Product rules only; the layout, placement and components come from the designer (TR-036 items 1 to 7). Requirements: R-CL-50 to R-CL-57; tickets T16.01 to T16.06, T17.02. Copy: `../copy.md`.

## Job
Talk to one Claude session, see what it is doing, answer what it asks, and stop it, in Command Center.

## Entry points
Start in Claude (Chat or Terminal); Open conversation and Respond on a card, the drawer, Home's Waiting for you and "Claude is working on" rows, toasts and OS notifications; a row in a project's session list or the general conversations list; New session / New conversation; the toast "Claude started on …" [Open]. A link to a session reopens it (the URL names the session, as v1's drawer URL names the task).

## What Juan should notice first
Whether Claude needs him (a pending card), then whether it is working, then the latest text.

## Parts, in order of importance
1. **Pending cards** (permission, question, plan; flows/answer-claude.md). Never hidden by scrolling: when one is pending and Juan has scrolled up, a "1 request waiting" jump control shows.
2. **Session header**: title (editable, sessions.md rule 29); what it belongs to (task: status badge and a link to the task's drawer; project: project dot and name linking to the board; general: "General"); state; the Chat | Terminal switch (flows/switch-view.md); the menu C-SES-3 (Stop only while working; Open folder opens the folder in Explorer or Finder, R-OS-23; Close closes the view and never stops Claude, sessions.md rule 12).
3. **Conversation** (chat view):
   - Juan's messages; Claude's text streaming in as it arrives (markdown, code blocks with a Copy button, long words wrap, TR-023).
   - Tool activity as short rows in v1's activity wording ("Edited calc.py", "Ran npm test"), grouped and expandable.
   - Claude's thinking hidden by default and available on demand (quiet by default).
   - The result line after each turn (C-CHAT-3, *assumed, pending Q-064*).
   - Error, stopped and cancelled rows (C-CHAT-5 to C-CHAT-11).
   - The divider C-CHAT-4 before history read from an earlier run (resume, switch, migrated v1 or desktop conversations).
   - Updates live; it does not jump while Juan is scrolled up reading, and a "New messages" control takes him to the end.
4. **Composer**: multi-line input (C-CHAT-12, C-CHAT-13); Send, which becomes Stop while Claude works (C-CHAT-14); the permission-mode pill (Ask, Accept edits, Auto, Plan; C-SES-10 for read-only); the model pill.
   - A message sent while Claude works is **queued**: it shows at the end tagged C-CHAT-2 and goes to Claude when the turn ends, in order (R-CL-57). Juan can Remove a queued message until Claude takes it; it cannot be edited (Could).
   - Mode and model changes apply at once, without interrupting the turn (T16.06).
   - Disabled with a visible reason (TR-024): C-CHAT-15 (helper unreachable), C-CHAT-16 (folder missing, with Change folder), C-SES-11 (archived), C-CHAT-17 (switching). An empty message cannot be sent; Send is disabled with no reason text needed (v1 reply box rule).
   - The typed text survives closing and reopening the view during the same app run.
5. **Terminal view** (instead of 3 and 4): Claude Code's own screen. Colours follow the light or dark theme. A documented key moves focus out of the terminal (C-TERM-1; WCAG 2.1.2, key chosen by the designer). Copy and paste work with the platform's keys. States: Claude exited (C-TERM-2, Start again continues the conversation), reconnecting (C-TERM-3).

## States of the whole view
| State | What shows |
| --- | --- |
| Loading (opening an existing session) | Header at once; the conversation shows a loading state until history arrives (under 2 s normally). |
| New, empty | Header with C-SES-7, empty conversation, composer focused. For a task, the prompt is already sent (flows/start-in-claude.md). |
| Working | "Claude is working" indicator (no continuous animation under reduced motion; Q-048 spirit: nothing moves for long), streaming text, Stop. |
| Waiting | Pending card(s) at the end; composer still usable (a typed message is queued until the card is answered). |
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
Close (back to where Juan came from, focus returns to the element that opened it); the task, project or General link in the header; the sidebar.

## Accessibility
- The conversation is a `log` (polite). Streaming text is not announced word by word; a finished Claude message is announced once.
- New pending cards are announced once (flows/answer-claude.md).
- The composer has a visible label or an accessible name "Message Claude"; Send and Stop have text names.
- Focus order: header (title, switch, menu), pending cards, conversation, composer.
- The terminal's leave key is shown in the pane and in its accessible description.
- 44 px targets; WCAG 2.2 AA contrast in both themes, including terminal colours on its background.

## Acceptance criteria
1. Given Claude is streaming and Juan has scrolled up, then the view does not jump, and a "New messages" control appears.
2. Given a permission card pending while Juan is scrolled up, then a "1 request waiting" control is visible and takes him to the card.
3. Given Juan sends a message while Claude works, then it shows tagged "Queued", Claude gets it after the current turn, and Remove takes it out before that.
4. Given Juan picks Plan in the mode pill during a turn, then the turn continues and the next step follows Plan mode (T16.06).
5. Given the helper is unreachable, then Send and every card button are disabled and show "Can't send right now: Command Center is reconnecting to its background helper."
6. Given an archived project's session, then the composer is disabled with "This project is archived. Unarchive it to continue." and no switch or Stop shows (negative).
7. Given Close while Claude works, then the view closes, focus returns to what opened it, and Claude keeps working (negative: no stop).
8. Given the terminal has focus, when Juan presses the documented leave key, then focus moves to the next control outside the terminal.
9. Given 360 px width, then the page does not scroll sideways (negative).
10. Given reduced motion, then the working indicator does not animate continuously.

## Priority
Must.

## Open questions
Q-064 (result line). Placement: TR-036 item 1.
