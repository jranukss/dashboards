# Drawer

A side panel over the page for one task: header, scrolling body and a footer.

**Level:** Organism

**Use:** The task drawer. Focus moves to the title heading on open (it has `tabIndex=-1`), or to the reply box when opened through Respond.

**Avoid:** Not for moving between pages. One drawer at a time.

**You provide:** `title`, `titleAction` (the Edit title pen: Juan chose a heading plus pen, DQ-005, 2026-10-19), `eyebrow`, `children`, `footer`, `open`, `inline`, `loading`, `onClose`, `id`.

**States:** Open, loading, read-only, live (updates in place), overflow (body scrolls; header and footer stay), narrow (full width), light and dark.

**Accessibility:** `role="dialog"`, `aria-modal`, labelled by the title; focus trapped; Close is 44px.
