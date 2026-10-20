# ChatMessage

One message in a conversation with the Assistant or Claude; a filed note shows as a green receipt with Undo.

**Level:** Molecule

**Use:** Weekly sync Assistant, general-task conversations, and the drawer transcript. `from="tool"` is a one-line tool step ("Edited calc.py"); `final` marks Claude's final message; `failed` shows "Not sent" with Try again.

**Avoid:** Do not render markdown beyond bold, code and quotes.

**You provide:** `from` (`you` · `assistant` · `claude` · `tool`), `time`, `children`, `filed` `{client, text}`, `undone`, `onUndo`, `failed`, `onRetry`, `final`.

**States:** You, assistant, claude, tool step, final, receipt, undone receipt, not sent, overflow (wraps; code scrolls), light and dark.

**Accessibility:** Sender is visible text plus a hidden "said:"; Undo is named "Undo: ‹note›".
