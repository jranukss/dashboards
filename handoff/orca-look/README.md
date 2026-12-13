# Command Center on Orca's look: handoff for the tech lead

2026-12-13. Juan decided that the whole app takes Orca's look (Q-077 C: shadcn new-york-v4 on Tailwind 4, Radix, lucide, Orca's tokens and type, light and dark) while our layouts and behaviour stay (Q-090 A): the board with drag, Home tiles and panels, Due dates, Weekly sync notes. Rule: copy Orca's ways, do not design from scratch. This folder says what draws each screen and component now, where the new settings go, what Orca's tokens get wrong and the fix, and what happens to everything we built before. Nothing here changes a requirement.

## Reading order
1. `design-spec.md`: stack, tokens (Orca's, plus two of ours), type, status and project colour tables, shell and layout, motion, focus, icons, copy.
2. `title-bar.md` (Orca title bar, DQ-024 = B) and `accounts.md` (E21 design, answer to TR-049), then `component-map.md`: each of our 58 design-system components, the Orca file that replaces it, and what we keep.
3. `screen-map.md`: each screen, the Orca pieces, what stays, what changes.
4. `settings.md`: Orca's appearance settings (what we take), where auto-continue (CP-75), dictation (CP-46), Switch account (CP-76) and Full access (CP-48) go.
5. `accessibility.md`: contrast, targets, reduced motion and 360 px on Orca's values; 16 findings with Orca-faithful fixes.
6. `supersession.md`: the old design system, canvas, handoff files, and which existing tickets' visuals are superseded.
7. `sizing.md`: counts and risks.
8. `open-items.md`.

## Links
- Orca source (read-only, 521097c8): scratchpad copy named in the task; paths in these files are under `src/renderer/src/`.
- Chat parity requirements: `../../product/chat-parity/` (README, stack, the reversal table); decisions `../../product/decisions.md`.
- Behaviour handoff (still valid for states, keyboard, copy, responsive rules): `../README.md`, `../screens/`, `../v2/`.
- Design records: `../../design/` (`open-questions.md` DQ-022 to DQ-024, `review/findings.md` F-137 to F-152, `review/po-requests.md` CR-V2-11 to CR-V2-13, `changelog.md`).
- The retired CC design system artifact: https://claude.ai/artifact/3TquFiAHpDG2xh7CQkQwSc. The canvas (now layout reference): https://claude.ai/artifact/5XcwYBaVTSLELPgYRufTsV.

## What this review found
- 18 findings (F-137 to F-154; the last two came with accounts and the title bar), the first 16 on Orca's own tokens and components against WCAG 2.2 AA and our floor: 7 major, 7 minor, 2 cosmetic. All 16 have a fix in the spec; none needs a requirement change. The ones that matter most: Orca's focus ring is 1.5:1 on light (F-137); input and switch edges are 1.3 to 1.8:1 (F-138, F-139); Orca's board has no keyboard or touch move (F-147), so we keep our dnd-kit layer and take only the look; dictation in Hold mode cannot be started from the keyboard (F-145); no 360 px layout exists in Orca (F-149).
- 3 change requests to the product owner (CR-V2-11 to CR-V2-13), none sent (product owner not reachable from this run).
- 3 questions for Juan (DQ-022 to DQ-024), all answered 2026-12-13: A, A, B (Orca Settings layout, no Full access confirm, Orca title bar).
- TR-047 (sticky sidebar) answered: accepted; T20.15 is absorbed by the shell ticket. TR-049 (accounts) answered in `accounts.md`.

## Open risks
1. **Board drag** is the one place a copy of Orca would hurt Juan: take Orca's look, never its drag code.
2. **No accent colour.** Primary buttons and selection are neutral by Orca's design; attention is carried by the orange Waiting-for-you hue, icons and words.
3. **Nothing was rendered.** Contrast is calculated, classes were read; no browser, axe or screen reader was used. QA runs axe per state and checks 360 and 320 px.
4. **Voice** is the largest new Settings piece and part of the release gate (Q-087 A).
5. **Two ways of drawing during the transition** (`src/ds` and `ui/*`): migrate screen by screen, never mix on one screen.
