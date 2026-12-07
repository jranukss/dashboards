# E16 · Chat view

Status: in progress (2026-12-06: T16.01 to T16.26 merged into v2; reopened for T16.27 polish and T16.28 keyboard drag, Juan's bug triage)

## Goal
Juan opens a Claude session from a task, a project or a general conversation and talks to Claude right there in our design: a full session page at `/sessions/:id` with streaming replies, tool activity, docked permission, question and plan cards, stop, and mode and model controls.

## What Juan can verify when it is done
- Start in Claude on a task opens the session page; Claude's reply streams in; the card moves on the board.
- A permission, question or plan card can be answered on the page; Respond from Home, the card, the toast or a notification lands on the oldest card.
- A project has a Claude sessions tab with sessions not tied to a task; General conversations in the sidebar runs read-only conversations.
- After a Stop, an error or a crash, messages Juan had queued show above the box tagged Paused, with Send, Edit, Remove and Resume; Claude never starts on them by itself (Juan's Q-069 C).
- Home's Waiting for you shows sessions with Permission, Question or Stopped tags.

## Assumed answers this epic is built on (pending Juan)
Design DQ-010 = A (full page), DQ-011 = A (cards docked above the composer); product Q-055 = C (third tab), Q-056 = A (both kinds of general conversation), Q-057 = A (sessions without a task on Home), Q-058 = A (Claude Code's default model), Q-061 = A (delete with Undo), Q-064 = A (result line shows duration), Q-065 = A (Waiting tile counts tasks only). If Juan picks differently, the layout tickets change, not the server work.

## Tickets, in order

Design-system port (src/ds only; may start now, beside E14):

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T16.01](T16.01-chat-design-system-port.md) | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | none | agent | M | yes |
| [T16.10](T16.10-menu-radio-and-focus.md) | Menu: radio items, second lines, open upwards, v2 focus pattern (re-check the Move menu) | none | agent | S | yes |
| [T16.07](T16.07-session-molecules-port.md) | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | T16.01 | agent | M | yes |
| [T16.08](T16.08-cards-port.md) | Port PermissionCard (with the plan card) and QuestionCard | T16.01 | agent | M | yes |
| [T16.11](T16.11-terminal-startup-attention-port.md) | Port TerminalPane, StartupNotice and the AttentionPanel request tags | T16.01 | agent | M | yes |
| [T16.09](T16.09-composer-header-log-port.md) | Port Composer, SessionHeader and SessionLog | T16.01, T16.10 | agent | M | yes |
| [T16.15](T16.15-composer-paused-rows-port.md) | Port the Composer's paused rows, Remove all and Edit on queued rows (TR-041 designed, 5963884) | T16.09 | agent | M | yes |

Parallel port tickets all add to `src/ds/ds.types.test.ts` and the gallery index: each adds its own block; the second to merge rebases.

Session UI (needs E15's API):

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T16.02](T16.02-chat-view.md) | The session page: history, streaming, send, queue, stop | T16.07, T16.09, T15.07 | agent | M | no |
| [T16.03](T16.03-permission-and-question-cards.md) | Docked permission, question and plan cards, and Respond opens them | T16.02, T16.08, T15.09, T15.12, T20.02 | agent | M | no |
| [T16.04](T16.04-start-in-claude-in-app.md) | Start in Claude opens an in-app session | T16.02, T16.18 | agent | M | no |
| [T16.06](T16.06-mode-and-model-controls.md) | Permission-mode and model pills in the composer | T16.02 | agent | S | yes |
| [T16.19](T16.19-reload-mid-turn-once.md) | Reload mid-turn shows each item once (transcript and stream do not overlap) | T16.02 | agent | M | yes |
| [T16.18](T16.18-sessions-in-client-cache.md) | Session records in the client cache (lists, Home and the session page read live records) | T16.02 | agent | S | no |
| [T16.05](T16.05-project-and-general-sessions.md) | The project's Claude sessions tab and New session | T16.02, T16.18 | agent | M | no |
| [T16.12](T16.12-general-conversations.md) | General conversations page and New conversation | T16.05, T16.18 | agent | M | no |
| [T16.13](T16.13-rename-and-delete-session.md) | Rename a session and delete project or general sessions with Undo | T16.05, T16.18 | agent | S | yes |
| [T16.14](T16.14-sessions-on-home.md) | Sessions on Home: Waiting rows with tags, owner lines and counts | T16.03, T16.05, T16.11, T16.18 | agent | S | no |
| [T16.16](T16.16-paused-messages-on-the-page.md) | Paused messages on the session page (Send, Remove, Resume, Remove all; Juan's next turn sends them) | T16.02, T16.15, T15.07 | agent | M | no |
| [T16.17](T16.17-edit-a-paused-message.md) | Edit a paused or queued message in place (the queue waits while a queued one is edited) | T16.16, T15.11 | agent | M | no |
| [T16.20](T16.20-board-quiet-on-session-changes.md) | The board stays still when only a session changes (BUG-101) | T16.18 | agent | S | yes |
| [T16.21](T16.21-quick-reply-shows-once.md) | A turn that ends before the session page loads shows once (BUG-104) | T16.05 | agent | M | yes (not with T16.04) |
| [T16.22](T16.22-docked-card-footer-pinned.md) | Docked cards keep their heading and buttons in view, and the log keeps a floor above the dock (CR16.03-05, BUG-111; TR-044 ruled 855a25a) | T16.03 | agent | M | yes (not with T16.26) |
| [T16.23](T16.23-session-toasts-and-notifications.md) | Project sessions and general conversations raise the "needs an answer" toast and notification (CR16.03-02) | T16.03, T16.14 | agent | S | no |
| [T16.24](T16.24-other-answer-visible-text.md) | An Other answer with no visible text keeps Send answers disabled (BUG-110, BUG-091) | T16.03, T15.12 | agent | S | yes |
| [T16.25](T16.25-space-drop-no-move-menu.md) | Dropping a card with Space does not open its Move menu (BUG-086; board fix, also on v1) | none | agent | S | yes |
| [T16.26](T16.26-session-page-no-sideways-scroll.md) | The session page has no sideways scrollbar at 360 px (BUG-103) | none | agent | S | yes (not with T16.22) |
| [T16.27](T16.27-v2-polish-bundle.md) | v2 polish: full-width confirm buttons at 360 px, "Waiting for you" on a migrated waiting conversation, no desktop states in the gallery, not-allowed cursor on a disabled Choice (BUG-116, BUG-123, BUG-124, BUG-130) | none | agent | M | yes |
| [T16.28](T16.28-keyboard-drag-past-long-card.md) | A keyboard drag moves the first card down past a long, truncated neighbour (BUG-128; board fix, also on v1) | none | agent | S | yes (not with another DragBoard.tsx ticket) |
