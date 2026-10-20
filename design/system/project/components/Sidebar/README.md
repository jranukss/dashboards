# Sidebar

The app's main navigation: pages, notebooks, projects with open-task counts, archived projects, Settings and connection status.

**Level:** Organism

**Use:** Every screen. Projects lists only active ones, alphabetically; archived ones sit under the Archived projects disclosure. Settings sits at the bottom (Q-007); each status line links to Settings → Machine.

**Avoid:** Do not add page-specific actions here.

**You provide:** `active`, `nav` (`[{id,label,icon,meta,metaTone,metaLabel,href}]`), `projects`, `archived`, `archivedOpen`, `notebooks`, `status` (`[{label, ok, href}]`), `settingsHref`, `settings` (false hides it), `onNewProject`.

**States:** Default, active row, archived open/closed, Due count hidden at zero / red with icon when overdue, CLI missing (off dot), many projects (scrolls), light and dark. Narrow: AppShell puts it behind the menu button.

**Accessibility:** `nav` "Main"; group labels are headings; counts read with their meaning; the archived disclosure has `aria-expanded`; rows 44px.
