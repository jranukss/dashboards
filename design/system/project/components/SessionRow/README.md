# SessionRow

One Claude session in a list.

**Level:** Molecule

**Use:** The project's Claude sessions tab (Q-055 = C), the General conversations page (Q-056 = A), and the task drawer's session line.

**Avoid:** Not on the board (a task card is the unit there).

**You provide:** `title`, `state` (SessionBadge states), `owner` `{label, color}` (project or task; "General conversation" has no dot), `line` (activity, the pending question, or the last text; two lines at most), `time` (C-SES-2: "Last active 4 min ago" as "4 min", "Nov 17"), `view` (the view it last used, shown as an icon and a word, as the project list requires), `href` or `onOpen`.

**States:** Working, waiting, idle, stopped, long title and long line (clamped to two lines, full text in the session), narrow (badge and time drop under the text), light and dark.

**Accessibility:** One link or button whose name is built from the visible content in visible order ("title, owner, state, line, time"; WCAG 2.5.3). Row height at least 44px.
