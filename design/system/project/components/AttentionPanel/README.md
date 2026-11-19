# AttentionPanel

Waiting for you: every Claude session that stopped to ask a question, each with one button, Respond.

**Level:** Organism

**Use:** Top of Home. One Respond per item (Q-003): the app opens the desktop app for desktop sessions and the drawer's reply box for background runs. The title opens the drawer.

**Avoid:** Only questions from Claude belong here. No second "Open in Claude" button.

**You provide:** `items` `[{id, title, project, question, asked, long, expanded, onToggle, onOpen, onRespond}]`, `limit` (5), `showAll`, `onShowAll`, `loading`.

**States:** Empty, one, many ("Show N more"), long question ("Show all"), loading (skeleton only, no text on the right of the heading until the answer is known), live, light and dark.

**Accessibility:** `section` labelled "Waiting for you"; items are a list, each title a heading with a button; Respond is named "Respond to ‹title›"; new items are not announced here (the notification does that). Tab order per item: title, Show all / Show less (only when the question is long), Respond; Show N more follows the list. It matches the visual order (F-108).
