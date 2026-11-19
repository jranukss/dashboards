# ActivityGroup

Claude's steps between two messages, on one quiet line that opens into a list.

**Level:** Molecule

**Use:** The chat view. Each run of tool calls (and Claude's thinking) between two messages is one group. While a step runs, the line shows it ("Editing calc.py"); when it ends it reads "4 steps" (or "4 steps, 1 failed"). Labels use v1's activity wording ("Edited calc.py", "Ran npm test" once done; "Editing calc.py" while running).

**Thinking:** hidden by default (quiet by default, product/v2/screens/session-view.md): a row with `kind: 'think'`, label "Thought for 8 s", collapsed; its text is the `detail`.

**Avoid:** Not for the final answer or for anything Juan must act on (cards do that). Don't auto-expand while a step runs: the line already shows it.

**You provide:** `items` `[{label, kind, state, detail, open}]` (`kind`: run, edit, read, search, web, think, other; `state`: running, done, failed), `summary`, `time`, `open` / `defaultOpen`, `onToggle`.

**States:** Collapsed (done), collapsed (running), collapsed (failed), expanded, a row with output expanded, long label (cut with an ellipsis; full text in the output), light and dark.

**Motion:** None of its own. The running mark is a steady `LiveDot` (no endless animation: nothing moves for more than 5 s, WCAG 2.2.2).

**Accessibility:** The header is a button with `aria-expanded` and `aria-controls`, named "Steps: ‹summary›". A row with output is a button the same way; its output is a focusable region named "Details of ‹label›; use arrow keys to scroll". State is a word ("Running", "Failed") or a hidden "Done", never colour alone. 32px rows on desktop, 44px on touch.
