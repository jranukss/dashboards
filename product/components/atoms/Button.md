# Button (atom)
Status: reviewed.

- **Purpose:** the action control: `primary` for the one main action on a surface, `secondary` for others, `ghost` for low emphasis, `danger` for destructive actions.
- **Where it appears:** page headers, dialog and drawer footers, cards (`size="sm"`), banners, empty states.
- **Content and data:** a sentence-case label that says exactly what happens ("Archive project", "Start in Claude"); optional icon before or after. Labels do not truncate; they wrap only on very narrow widths.
- **Behavior:** click, Enter or Space runs the action. With `href` it renders a link (navigation) in the same tab, unless `target` is set (Join opens a new tab). 1px press when active.
- **States:** default; hover (secondary fills `surface-2`, border `ink-2`); focus (2px `focus` outline, 2px offset); active (1px press); disabled (when a disabled button blocks Juan, the reason is shown next to it); loading (label kept, spinner replaces the icon, `aria-busy`, a second click does nothing); read-only (on archived surfaces action buttons are removed, not disabled); empty, error, live, overflow: n/a; light and dark from tokens.
- **Rules:** one primary per header or footer; never two primaries side by side; `danger` only for destructive actions; `size="sm"` (32px) only inside cards and rows.
- **Accessibility:** native `<button>` or `<a>`; accessible name is the label; `md` and `lg` are 44px; `sm` inside cards keeps enough spacing from neighbouring targets (WCAG 2.2 SC 2.5.8); label contrast 4.5:1.
- **Acceptance criteria:**
  1. Given a primary Button, when Juan presses Enter on it, then its action runs once.
  2. Given a Button in its loading state, when Juan clicks it twice, then the action does not run a second time (negative).
  3. Given any page header or dialog footer, then it shows at most one primary Button.
- **Priority:** Must.
- **Questions (decided):** none.
