# Composer

The session's message box: input, permission-mode pill, model pill, Send, Stop, and the queue.

**Level:** Organism

**Use:** The bottom of a session page (chat view). One composer per session.

**Behaviour:**
- Enter sends, Shift+Enter adds a line, Enter during IME composition is ignored (Q-029). The box grows to 220px, then scrolls.
- **Permission pill** (opens upward): Ask, Accept edits, Auto, Plan only (TQ-016 = A; there is no way to skip permissions). Each item shows its caption (C-START-8 to C-START-11). It changes the running session at once. A general conversation shows a fixed **Read-only** tag instead (`lockedMode`, C-SES-10).
- **Model pill:** the models from Settings. It changes the next turn.
- **While Claude works:** Enter queues; the primary button reads **Queue message** and **Stop** (C-CHAT-14) appears beside it. Queued messages sit above the box as dashed rows tagged "Queued" (C-CHAT-2) with a Remove button each; they send in order when the turn ends. (Placement above the box, not at the end of the log, is a design choice: it stays visible however far Juan scrolls. Wording "Queue message" is proposed, CR-V2-06.)
- **While a request waits** (card docked above): the hint reads "Answer the request above first, or your message waits in the queue."
- **Disabled with a reason** (TR-024): the reason shows above the box with an alert icon and, when there is one, an action; the box is disabled and linked to it. Reasons: C-CHAT-15 (helper unreachable), C-CHAT-16 (folder missing, with Change folder), C-SES-11 (archived), C-CHAT-17 (switching). A stopped session is not disabled: its Stopped row says "Send a message to continue."

**You provide:** `value`, `onChange`, `onSend`, `onStop`, `working`, `waiting`, `readOnly`, `disabledReason`, `disabledAction`, `mode`, `onModeChange`, `models`, `model`, `onModelChange`, `queued`, `onRemoveQueued`, `placeholder`, `hint`, `sendLabel`.

**States:** Empty, typing, working with queue, waiting on a request, disabled with each reason, read-only, pill menu open, long message (scrolls), narrow (pills wrap above full-width buttons), light and dark.

**Accessibility:** Label "Message to Claude" (hidden), hint and reason linked with `aria-describedby`. Pills are menu buttons named "‹value›, permission mode" and "‹value›, model" (they start with the visible text, WCAG 2.5.3); their lists are radio menus (`menuitemradio`, `aria-checked`). Stop and Queue message are real buttons. Remove is named "Remove queued message: ‹first words›…". Focus stays in the box after sending. Keyboard: Tab: box, permission pill, model pill, Stop, Send.
