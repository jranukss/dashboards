# Task drawer

- **Artboards:** "Task drawer" (In progress, desktop) and "Task drawer states" #1 to #7.
- **Requirements:** product/screens/task-drawer.md (AC 1 to 11), flows/answer-claude.md, flows/start-task-with-claude.md, flows/general-task-conversation.md, R-CL-24, R-CL-30 to R-CL-34, R-TASK-1, Q-003, Q-004, Q-013, Q-014, Q-016, Q-024, Q-029, Q-037, Q-043, CR-002, CR-003, CR-015.

## Components in order
1. **Drawer** over a scrim.
   - Eyebrow: StatusBadge, Claude Tag (when there is a conversation), and the project as a link: ColorDot + name to its board, or "General task" to General tasks.
   - Title: an `h2` with `titleAction` = IconButton pen "Edit title". The pen swaps in a TextInput; leaving the field saves, Escape reverts, and an empty title reverts (Juan chose this, DQ-005).
2. **Live banner** (a section, not the Banner component), one of:
   - Working: accent-soft. "Claude is working. ‹activity›, started N min ago in the Claude desktop app / in the background." Plus **Open in Claude** (desktop) or **Open a copy in Claude** (background; "Open in a terminal" when Settings says A terminal). Background runs also get **Stop** (`stop` icon).
   - Launch pending: surface-2 with a clock. Plus **Try again** after 2 minutes.
   - Waiting, desktop: waiting-soft, "Claude is asking · N min ago", the whole question (scrolls), **Respond** (primary) with the caption "Opens this conversation in the Claude desktop app. Answer there."
   - Waiting, background: the same, plus a Field "Your answer" with TextArea, **Send reply** (disabled while empty) and the hint "Enter sends · Shift+Enter for a new line".
   - Archived: "Still running in the Claude desktop app." + Open in Claude, or "Stopped when the project was archived. The conversation is kept."
3. **Field** Details (TextArea).
4. Field grid:
   - Move to (Select: 5 statuses, or 3 for general tasks).
   - Project (Select or Combobox; disabled with the hint "Linked to a Claude session in ‹folder›" while a session exists, Q-037).
   - Due (DateInput).
   - Priority (Segmented: None, Low, Medium, High).
5. One of:
   - No conversation yet: a dashed card with **Start in Claude** (primary) and **More options** (ghost, opens the dialog).
   - General task: **ChatPanel** "Claude" (Talk to Claude about this starts the conversation, with the composer prefilled), plus Continue in terminal and Open a copy in Claude.
6. **Conversation** (`role="log"`): ChatMessages. Tool steps are `from="tool"`; the final message is `final`.
7. **Session** `dl`: Folder, Runs in, Model, Started.
8. **History** `ol`: time, StatusBadge, text.
9. Footer:
   - **Open in Claude**, only when a session exists and no banner shows that button.
   - Spacer.
   - **Delete task** (danger, at once, with an Undo toast).
   - Read-only: the caption "Read-only while the project is archived".

## States and triggers
| # | State | Trigger |
| --- | --- | --- |
| main | In progress, desktop | Session live, desktop |
| — | In progress, background | Session live, background: as main, with "in the background", Stop, and Open a copy |
| 1 | Waiting, desktop | Claude asked / permission prompt ("Approve the step in Claude") |
| 2 | Waiting, background | Same, background run: reply box |
| 3 | Pending, no conversation | No session |
| 4 | Launch pending over 2 min | Deep link opened, no session after 2 min |
| 5 | General task with a conversation, replying | General task with a chat |
| 6 | Read-only | Project archived |
| 7 | In review | Claude ended its turn without asking: final message highlighted, footer Open in Claude |
| — | Loading | Task not loaded: Drawer `loading` |
| — | Error | Start failed: "Couldn't start Claude: ‹reason›" inline under the banner |
| — | Deleted elsewhere | Close the drawer, info toast "This task was deleted in another tab." |

## Responsive
- Desktop: 560px wide.
- Below 768px: full width; the field grid becomes one column; the toast region sits above the footer.

## Keyboard path and focus
- On open, focus goes to the title `h2`. Opened through Respond on a background run, it goes to the reply box. Opened through Open conversation, it goes to the conversation log.
- Tab order:
  1. Edit title.
  2. Close.
  3. Banner buttons.
  4. Details.
  5. Fields.
  6. Start / More options or the composer.
  7. Footer.
- Escape closes the drawer (it first reverts a field being edited). Focus returns to the card. A typed reply or details text is kept as a draft per task.
