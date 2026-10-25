# CommandTrigger

The wide button that opens the command bar, where plain English becomes actions.

**Level:** Molecule

**Use:** Top of Home, under the greeting. The placeholder shows a real example with one of Juan's projects.

**Avoid:** Only one per screen.

**You provide:** `placeholder`, `shortcut`, `onClick`, `disabled`, `disabledReason` ("Claude CLI not found").

**States:** Default, hover, focus, disabled with its reason, light and dark.

**Accessibility:** No `aria-label`. The name is the visible content (WCAG 2.5.3 Label in Name, TR-005): the placeholder, then the key, e.g. "Tell Claude what to do: “add a task to Dashboards: hook up calendar, due Friday” Ctrl K". `aria-keyshortcuts="Control+K"` announces the shortcut; the reason is linked with `aria-describedby`.
