# Prose

Styling for rendered markdown from Claude.

**Level:** Atom (a styled wrapper, no logic)

**Use:** Claude's text in a session, a plan inside a permission card. The app renders markdown to elements and passes them as `children`; `ChatMessage variant="plain"` already applies it.

**Rules:**
- Headings step down: h1 and h2 look like `heading` (16px), h3 and h4 like `body-strong`; Claude's text never competes with the page title.
- Long words, paths and URLs wrap (`overflow-wrap: anywhere`, TR-023). Tables and code blocks scroll sideways inside their own box.
- Links are `accent` and underlined. Inline code is `mono` on `surface-2` with a hairline.
- Fenced code is a `CodeBlock`, not a bare `pre`.
- Never render raw HTML from Claude; strip control and ANSI characters before display.

**You provide:** `children`, `className`.

**States:** Paragraphs, lists, headings, quote, rule, table, links, inline code, long word, light and dark.

**Accessibility:** Real headings, lists and tables, so a screen reader keeps the structure. A scrollable table needs a focusable box: wrap it as `<div tabindex="0" role="region" aria-label="Table; use arrow keys to scroll">` when it overflows.
