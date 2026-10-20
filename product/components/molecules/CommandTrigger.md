# CommandTrigger (molecule)
Status: reviewed.

- **Purpose:** the wide button on Home that opens the command bar, showing a real example of what Juan can type.
- **Where it appears:** Home, under the greeting; once per screen.
- **Content and data:** spark icon, placeholder "Tell Claude what to do: “add a task to Dashboards: hook up calendar, due Friday”" (the project in the example should be one of Juan's active projects; when there are none, a generic example), Kbd "Ctrl K".
- **Behavior:** click, Enter or Space opens the command bar; Ctrl K anywhere does the same.
- **States:** default, hover, focus, light and dark; disabled when the Claude CLI is not found ("Claude CLI not found", per R-OS-5). Loading, empty, error, live, read-only, overflow: n/a (placeholder ellipsis on narrow widths).
- **Rules:** one per screen.
- **Accessibility:** a button named "Tell Claude what to do (Ctrl+K)"; `control-lg` height.
- **Acceptance criteria:**
  1. Given Juan activates the trigger, then the command bar opens with focus in its input.
  2. Given the trigger is on Home, then no second trigger appears on the same screen (negative).
- **Priority:** Must.
- **Questions (decided):** Q-019, Q-020.
