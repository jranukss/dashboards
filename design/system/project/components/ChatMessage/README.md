# ChatMessage

One message in a conversation with the Assistant or Claude; a filed note shows as a green receipt with Undo.

**Level:** Molecule

**Use:** Weekly sync Assistant, general-task conversations, and the drawer transcript. `from="tool"` is a one-line tool step ("Edited calc.py"); `final` marks Claude's final message; `failed` shows "Not sent" with Try again.

**Avoid:** Do not render markdown beyond bold, code and quotes.

**v2 (session pages):** `variant="plain"` (Claude only) drops the bubble: the text is full width and styled as `Prose`, so long answers read as a document. Juan's own messages stay right-aligned bubbles (wrapped, line breaks kept). `streaming` sets `aria-busy` while text is still arriving; the session log does not announce streaming text (see SessionLog). Fenced code inside Claude's text is a `CodeBlock`.

**You provide:** `from` (`you` · `assistant` · `claude` · `tool`), `time`, `children`, `filed` `{client, text}`, `undone`, `onUndo`, `failed`, `onRetry`, `final`, `variant`, `streaming`.

**Code and scrolling:** a bubble whose content holds a `<pre>` becomes a focusable region (`tabindex="0"`, `role="region"`, named "Your message with code; use arrow keys to scroll" for `you` and "‹sender›'s message with code; use arrow keys to scroll" otherwise, e.g. "Claude's message…"), so keyboard users can scroll it (axe `scrollable-region-focusable`). `scrollable` forces this for other content.

**States:** You, assistant, claude, tool step, final, receipt, undone receipt, not sent, overflow (wraps; code scrolls), light and dark.

**Accessibility:** Sender is visible text plus a hidden "said:"; Undo is named "Undo: ‹note›".
