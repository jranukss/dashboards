# E12 · Settings and Claude Code hooks

Status: todo

## Goal
Settings shows what Command Center found on the machine and holds Juan's few choices; Claude Code hooks are installed on first run so cards move the instant Claude starts, stops or asks.

## What Juan can verify when it is done
- Sidebar → Settings: Machine rows say Found / Not found with paths and reasons; Check again works.
- Settings → Claude → Remove hooks: only Command Center's entries leave `~/.claude/settings.json`; Install hooks puts them back.
- First run shows the one-time hooks banner on Home; after Close it never returns.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T12.01](T12.01-settings-page.md) | Settings page | T04.01, T01.04, T07.10 | agent | M | no |
| [T12.02](T12.02-hooks-spike.md) | Spike: how Claude Code runs our hook on Windows | T01.06 | with Juan | S | yes |
| [T12.03](T12.03-hooks-installer.md) | Hooks installer and remover | T12.02, T02.05 | agent | M | no |
| [T12.04](T12.04-hook-script-and-endpoint.md) | Hook script and the hook endpoint | T12.03, T07.03 | agent | M | no |
| [T12.05](T12.05-hooks-ui-and-first-run-banner.md) | Hooks in Settings and the first-run banner | T12.04, T12.01, T09.01 | agent | S | no |
| [T12.06](T12.06-claude-cost-line.md) | Settings: what Command Center's Claude calls cost | T12.01, T01.08 | agent | S | yes |
