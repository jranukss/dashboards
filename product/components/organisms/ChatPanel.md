# ChatPanel (organism)
Status: reviewed.

## Purpose
A conversation surface (heading, message log, one composer) for the Weekly sync Assistant and for a general task's conversation with Claude.

## Where it appears
Weekly sync notes side column ("Assistant"); the task drawer of a general task ("Claude"). Project tasks show their transcript in the drawer read-only (R-CL-33) and reply through the reply box or the desktop app, not through a ChatPanel composer.

## Content and data
- Heading with the spark icon: "Assistant" or "Claude"; optional description.
- Log: ChatMessages in time order. Weekly sync: this week's session only (a new week starts a new conversation; the old one is not shown). General task: every message of the task's conversation, rebuilt from the transcript (SPEC), including messages sent from the terminal.
- Composer: TextArea with placeholder, send Button (label `sendLabel`, default "Send"), key hint "Enter sends · Shift+Enter for a new line" (decided, Q-029).

## Behavior
- Send: the message appears at once; composer clears and disables; "Assistant is writing…" or "Claude is replying…" shows at the end of the log; the log scrolls to the newest message unless Juan has scrolled up (then a "New message" pill jumps down).
- Empty composer: Send disabled.
- Failure: the message gets "Not sent · Try again"; the text is kept.
- One composer per panel.

## States
Empty log (Weekly: "Tell me what happened this week." as a quiet line; General: the Talk to Claude about this start state, flows/general-task-conversation.md); sending; replying; error; long log (scrolls inside, newest at the bottom); read-only (archived: no composer); light and dark. Hover/focus on controls. Disabled while replying.

## Rules
The Assistant can only answer (tools off, R-NB-1); general conversations use read-only tools plus web (R-CL-41).

## Accessibility
`section` named by the title; the log is `role="log"` with polite announcements of new replies; the composer has a label ("Message"); the send hint is text; focus stays in the composer after sending.

## Acceptance criteria
1. Given Juan sends a message, then it shows immediately and the composer is disabled until the reply arrives.
2. Given the reply fails, then Juan's text is not lost and Try again resends it (negative: no silent drop).
3. Given Juan has scrolled up to read, then a new reply does not yank the log down.
4. Given a screen reader, then each new reply is announced once.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-029.
