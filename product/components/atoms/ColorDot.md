# ColorDot (atom)
Status: reviewed.

- **Purpose:** identify a project by its colour next to its name.
- **Where it appears:** sidebar, project cards, task meta, DueRow, drawer header, command bar preview, Home Waiting items.
- **Content and data:** the project's colour (cobalt, violet, green, amber, rose, teal) from the store; `faded` for archived projects.
- **Behavior:** not interactive.
- **States:** six colours; faded; light and dark. Others n/a.
- **Rules:** identification only; always next to the project name; never text or status. Colour of imported projects: Q-035.
- **Accessibility:** `aria-hidden` (the name carries the meaning).
- **Acceptance criteria:**
  1. Given an archived project in the sidebar, then its dot is faded.
  2. Given two projects share a colour, then every screen still names them (negative: nothing depends on colour alone).
- **Priority:** Must.
- **Questions (decided):** Q-035.
