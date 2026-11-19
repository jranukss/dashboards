# PermissionCard

Claude asks to use a tool, or to approve its plan. Juan allows once, always allows, or denies.

**Level:** Organism

**Use:** The chat view. A pending card is **docked** above the composer (never inside the scrolling log), so it is always in view and never covers focused text (WCAG 2.4.11). When answered it becomes a one-line receipt in the log. Home and the drawer never approve in one click: Respond opens the session at the card.

**Heading by what Claude wants** (C-PERM-1 to C-PERM-4): "Claude wants to run a command", "Claude wants to edit a file" / "create a file", "Claude wants to open a web page" / "search the web", "Claude wants to use ‹tool label›"; the plan card reads "Claude has a plan" (C-PLAN-1). The tool's own name sits in a small mono tag. The question line (C-ASK: "Run `npm test`?") is what the board, Home and the receipt show.

**Body:** the command in a mono block (`code`), a file path (`path`), or a compact diff (`diff`: sign column, line numbers, added lines on `status-done-soft`, removed on `danger-soft`; the sign is text, so colour is never the only signal). Up to 220px tall, scrolls.

**Buttons:** Allow once (primary, first), Always allow (only when Claude offers a rule; the rule and where it is saved are written under the buttons: "npm test · saved in this folder's local Claude settings", C-PERM-6), Deny. "Tell Claude what to do instead" opens an optional note that goes with Deny (C-PERM-7). **Plan cards** (C-PLAN-2): Start with Accept edits (primary), Start and ask before edits, Keep planning (note: "Tell Claude what to change"); no Always allow.

**You provide:** `state` (`pending` · `allowed` · `always` · `denied` · `cancelled` · `lost` · `unreadable`), `kind`, `title`, `what`, `tool`, `summary`, `code`, `path`, `diff`, `rule`, `ruleScope`, `note` and `onNoteChange`, `onAllow`, `onAlways`, `onAllowAsk` (plan), `onDeny`, `disabled` (helper unreachable), `busy`, `docked`, `time`, `children` (a plan, as `Prose`).

**Receipts** (C-PERM-8 to C-PERM-10, C-PLAN-4): "Allowed once" · "Always allowed: ‹rule›" · "Denied" / "Denied: “‹note›”" · "Claude no longer needs this." · "Command Center couldn't read this request, so it told Claude no." · plans: "Plan approved" / "Kept planning". After a helper stop the card reads "Cancelled when the background helper stopped. Claude asks again when it continues." (proposed wording, CR-V2-06).

**States:** Pending (command, edit with diff, read, plan, no rule), note open, busy, allowed, always, denied with note, cancelled, lost, long command (wraps; scrolls), narrow (buttons wrap, full width under 480px), light and dark.

**Accessibility:** `section` (pending) or `group` (receipt) named by its heading; the heading is `tabIndex=-1` so Respond can focus it. The command block and the diff are focusable regions. Arrival is announced through the session log's status region (the C-ASK line: "Run npm test?"), and focus is not moved if Juan is typing. Buttons are 44px. Tab order: heading, command or diff, Allow once, Always allow, Deny, Add a note. Deny is not red: nothing is lost by denying, and `danger` stays for destructive actions.
