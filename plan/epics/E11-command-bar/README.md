# E11 · Command bar

Status: in-progress

## Goal
Ctrl+K anywhere opens the command bar; Juan types plain English, Claude proposes the action, and nothing happens until he confirms.

## What Juan can verify when it is done
- Ctrl+K → "add a task to Dashboards: hook up calendar, due Friday" → Claude understood (title, project, due) → Enter adds it.
- "sync: initech pushed the kickoff to nov" sends the note to the Assistant.
- After 20 s with no answer: "Couldn't reach Claude." with Edit in form.
- "add a task to the old site" → "Old Site is archived." with Unarchive, which unarchives exactly that project.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T11.01](T11.01-command-parser.md) | Command parser: plain English to one proposed action | T01.08, T02.06 | agent | M | yes |
| [T11.03](T11.03-archived-marker-id.md) | Command parser: the archived marker carries the project's id and fires on a named archived project | T11.01 | agent | S | yes |
| [T11.02](T11.02-command-bar-ui.md) | Command bar UI and performing the actions | T11.01, T11.03, T06.01, T07.04, T08.02, T10.03, T09.01 | agent | M | no |
