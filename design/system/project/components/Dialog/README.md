# Dialog

A modal for a decision or a short form: title, optional description, body and footer actions.

**Level:** Organism

**Use:** Add task, New project, More options (from the drawer only), Archive, Delete project, CLAUDE.md changed on disk, Discard changes, Remove hooks, Quit and stop Claude (alertdialog, danger button "Stop and quit", also opened from the tray), Assistant instructions, Clients, Copy fallback, and the command bar (`bare`). Sizes: `confirm` 480, `form` 560, `command` 760.

**Avoid:** Never stack dialogs. Use `inline` only in docs and mockups. Danger primary only for destructive confirmations.

**You provide:** `title`, `description`, `children`, `footer`, `open`, `inline`, `size` or `width`, `role` (`alertdialog` for destructive confirmations), `bare`, `error` (server refused: inline at the top), `onClose`, `id`.

**States:** Open, submitting (primary loading), invalid (Field errors), server refused (`error`), narrow (bottom sheet, buttons fill), light and dark.

**Accessibility:** `role="dialog"` or `alertdialog`, `aria-modal`, labelled by the title and described by the description; focus trapped; initial focus: first field, Cancel for destructive ones. Modality is the Tab trap, `aria-modal` and the scrim, not `inert` (toasts must stay clickable). Known limit: a Menu or pop-up list opened inside a Dialog portals outside the `aria-modal` subtree (see Drawer; T06.04 AC 8).
