# SessionHeader

The top of a session page: where it belongs, its title, its state and the controls that apply to the whole session.

**Level:** Organism

**Use:** Both views of a session (chat and terminal).

**Parts, in DOM and Tab order:** location (breadcrumb: the project with its colour dot › its Claude sessions tab or the task, or General › the conversation; a task session also shows the task's status badge and links to its drawer), title (an `h1`, with an Edit title pen: heading plus pen, like the drawer, DQ-005), **View** (Chat | Terminal, a radio group), a menu, then state, activity and folder.

**Menu (C-SES-3):** Stop (only while Claude works; interrupts the turn), Open folder, Close (closes the view and returns to where Juan came from; it never stops Claude). Project sessions and general conversations also get Delete session (Q-061, assumed), with an Undo toast.

**View switch:** while Claude works or a request waits, choosing the other view first asks "Stop Claude and switch to the terminal?" with Cancel and Stop and switch (C-SW-1 to C-SW-4). The `viewDisabled` prop is for archived projects.

**You provide:** `title`, `crumbs`, `state`, `pulse`, `activity`, `folder`, `fullFolder`, `view`, `onViewChange`, `viewDisabled`, `menu` (Menu items), `editing`, `draft`, `onDraftChange`, `onCommit`, `onRename`, `readOnly`.

**States:** Working, waiting, finished, stopped, failed; editing the title; read-only (archived: no pen, view locked); long title (wraps); long folder (cut with an ellipsis, full path in the title); narrow (View and menu drop below the title, View fills the width); light and dark.

**Accessibility:** `header` with a breadcrumb `nav` named "Session location". Focus lands on the `h1` (`tabIndex=-1`) when the page opens, or on the pending card's heading when opened through Respond. The pen swaps the heading for a text field named "Session title"; leaving it saves, Escape reverts, an empty title reverts. Segmented is one Tab stop with arrow keys (see Segmented). The menu follows the Menu pattern.
