# Drawer

A side panel over the page for one task: header, scrolling body and a footer.

**Level:** Organism

**Use:** The task drawer. Focus moves to the title heading on open (it has `tabIndex=-1`), or to the reply box when opened through Respond.

**Avoid:** Not for moving between pages. One drawer at a time.

**You provide:** `title`, `titleAction` (the Edit title pen: Juan chose a heading plus pen, DQ-005, 2026-10-19), `eyebrow`, `children`, `footer`, `open`, `inline`, `loading`, `onClose`, `id`.

**States:** Open, loading, read-only, live (updates in place), overflow (body scrolls; header and footer stay), narrow (full width), light and dark.

**Accessibility:** A `div` with `role="dialog"` and `aria-modal="true"`, labelled by the title (not an `aside`: axe forbids `role="dialog"` on `aside`). Focus trapped; Close is 44px. Modality is the Tab trap, `aria-modal` and the scrim, not the `inert` attribute: Menu lists render into `main` and toasts must stay clickable. Known limit: a Menu or other pop-up list opened inside the Drawer portals outside the `aria-modal` subtree, so a screen reader may not reach it as part of the dialog; keep such lists short and check them (T06.04 AC 8).
