# Command Center v1: the build plan

This folder is the technical plan for Command Center v1. The tech lead owns it, and coding agents execute it one ticket at a time.

## Read first
1. `STATUS.md`: where things stand. Every session reads it first.
2. `architecture.md`: how v1 is built, plus `adr/` for the reasons behind each choice.
3. The ticket you were given or picked, and every link in its Context.

## Other files
- `traceability.md`: maps every requirement, screen, flow and component to tickets.
- `decisions.md`: the tech lead's decisions and every change to `REQUIREMENTS.md`, with its source.
- `open-questions.md`: questions for Juan (TQ-###).
- `requests.md`: change requests sent to the product owner and the ux-designer (TR-###).
- `epics/E##-<slug>/`: one folder per epic, with a `README.md` and its ticket files.

## Sources, in order of authority
1. Juan's decisions:
   - `product/decisions.md`
   - `design/decisions.md`
   - `plan/decisions.md`
   - the project memory
2. `product/`: what the app does.
3. `handoff/` and `design/`: how it looks and behaves.
4. `REQUIREMENTS.md` (technical).
5. `SPEC.md`: historical only.

## Instructions for an agent executing a ticket
1. Read `STATUS.md`. Take the first ticket under **Next up**, unless you were given one. Its dependencies must all be `done`.
2. Read the ticket and everything its Context links to. Quote nothing back; just follow it.
3. Set `status: in-progress` and today's date in `updated:`. Add a progress-log line (`- <date> · started · <agent>`). Update its row in `STATUS.md` in the same change.
4. Work only inside the ticket's Scope. Never change what Out of scope names.
   - Drag to reorder and drag between lanes is a hard requirement. If `npx playwright test --grep @drag` exists, it must stay green.
   - Never edit `product/`, `design/` or `handoff/`.
5. Stop and set `status: blocked` (with the reason and what unblocks it) in two cases:
   - something in the ticket is unclear or wrong;
   - finishing it would need a decision.
   Do not guess.
6. Verify: run every command in the ticket's Verification section.
   - Tests must never touch Juan's real `data/`, `~/.claude` or project folders. Use the fixtures (`tests/fixtures/`, R-Q-3).
   - Take the listed screenshots: light and dark, plus 360 px when the ticket says so.
7. Fill **Evidence**: the commands you ran and their results, screenshot paths, the commit hash, and anything Juan should look at.
8. Only when every acceptance criterion is checked and Evidence is filled:
   - set `status: in-review`;
   - add a progress-log line;
   - update `STATUS.md`: the counts line, Next up, the Waiting for Juan list and the epic table.
9. Commit on branch `v1` (TQ-001 A: branched from `poc` after the planning folders were committed). If you are on another branch, stop and say so. Put the ticket id first in the message, for example `T03.02: port atoms part 1`. Don't push. There is no remote.

## Status rules (Juan's decision, 2026-10-19)
- `todo` → `in-progress` when an agent starts the ticket, with a progress-log line.
- `in-progress` → `in-review` only when every acceptance criterion is checked and Evidence is filled.
- `in-review` → `done` **only after Juan approves**. The main thread records his approval in the progress log (`- <date> · approved by Juan · main thread`) and updates `STATUS.md`.
- `blocked` needs a reason, plus the ticket or question that unblocks it.
- Change the ticket file and `STATUS.md` together, in the same session.
- The ticket file is the source of truth. If the two disagree, rebuild `STATUS.md` from the ticket files (`grep -r "^status:" plan/epics`).
- **Next up** lists the tickets whose dependencies are all `done`, in ticket order.
- An epic's status in its README:
  - `todo` until one of its tickets starts;
  - `in-progress` while any ticket is not done;
  - `done` when all are.

## Commands (available after T01.01)
Run them from `command-center/`.
- `npm run dev`: dev server at http://127.0.0.1:5280.
- `npm start`: the built server, for daily use (after T01.02).
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e`.
- `npm run verify`: all four. Every ticket runs it.
- `npm run shots -- <route> [--dark] [--narrow]`: saves screenshots to `test-results/shots/`.
