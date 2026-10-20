# CommandTrigger

The wide button that opens the command bar, where plain English becomes actions.

**Level:** Molecule

**Use:** Top of Home, under the greeting. The placeholder shows a real example with one of Juan's projects.

**Avoid:** Only one per screen.

**You provide:** `placeholder`, `shortcut`, `onClick`, `disabled`, `disabledReason` ("Claude CLI not found").

**States:** Default, hover, focus, disabled with its reason, light and dark.

**Accessibility:** Named "Tell Claude what to do (Ctrl+K)" with `aria-keyshortcuts`; the reason is linked with `aria-describedby`.
