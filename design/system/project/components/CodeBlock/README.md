# CodeBlock

A fenced code block in Claude's text, with its language and a Copy button.

**Level:** Molecule

**Use:** Inside `Prose` and `ChatMessage`, for every fenced block.

**Avoid:** No syntax colouring in v2 (one colour keeps contrast simple). Don't use it for a command Claude wants to run: that is a PermissionCard's `code`.

**You provide:** `code`, `language` (shown in mono; "text" when missing), `onCopy`.

**Rules:** The block is at most 360px tall and scrolls both ways. Lines do not wrap, so columns and indentation survive. Copy writes the whole block; the button reads Copied for 2 seconds.

**States:** Default, copied, long lines (scroll), many lines (scroll), light and dark.

**Accessibility:** The code area is a focusable region (`tabindex="0"`, `role="region"`) named "Code: ‹language›; use arrow keys to scroll", so keyboard users can scroll it (axe `scrollable-region-focusable`). The Copy button is named "Copy code" (its visible text starts the name, WCAG 2.5.3); "Copied to clipboard" is announced through a status region.
