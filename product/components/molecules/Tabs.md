# Tabs (molecule)
Status: reviewed.

- **Purpose:** switch between the sections of one project page: Board and Context.
- **Where it appears:** project page (live and archived).
- **Content and data:** "Board" with the count of open tasks in mono (same number as the sidebar project count); "Context" without a count.
- **Behavior:** each tab is a link to its own URL (Back works); arrow keys move between tabs. Leaving Context with unsaved CLAUDE.md changes asks first (screens/project-context.md).
- **States:** default, hover, focus, active (underline), light and dark. Disabled, loading, empty, error, live, overflow: n/a. Read-only: tabs still work on archived projects.
- **Rules:** not for moving between pages. Only two tabs (no Code tab, settled).
- **Accessibility:** a `nav` with "Project sections" and `aria-current="page"` on the active tab (links, not an ARIA tablist, because each tab has a URL).
- **Acceptance criteria:**
  1. Given Playground has 5 open tasks, then the Board tab and the sidebar both show 5.
  2. Given any project, then no Code tab exists (negative).
- **Priority:** Must.
- **Questions (decided):** none (Q-005 decided: the count is open tasks only; Done is never included).
