# Bugs

Minor problems that QA found outside a ticket's acceptance criteria. They pass QA (Juan's decision, 2026-10-19) and are recorded here.

- **QA** appends each one with the next free number.
- **The tech lead** triages them into a new ticket, a merge into an existing ticket, or "won't fix" with a reason, and records the outcome next to the bug.

Format:

```
### BUG-001 · <title>
- Found on: T##.## (QA round n)
- Steps: 1. … (start URL, fixture store)
- Expected: …
- Actual: …
- Evidence: test-results/qa/<id>/…png
- Suggested severity: minor | cosmetic
- Status: open | ticket T##.## | merged into T##.## | won't fix (reason)
```

No bugs yet.
