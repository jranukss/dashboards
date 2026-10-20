# AppShell (template)
Status: reviewed.

- **Purpose:** the page frame: Sidebar on the left, the page in a padded main column.
- **Where it appears:** every screen.
- **Content and data:** `sidebar`, page content, `theme`.
- **Behavior:**
  - Theme (decided, Q-017): follows the Windows light or dark setting and switches live when it changes; an override in Settings.
  - Narrow windows (decided, Q-018): below 768px the sidebar collapses behind a menu button in a top bar ("Command Center" + menu); the menu opens the Sidebar as an overlay; page padding is 16px.
  - Global keys: Ctrl K opens the command bar from any page; Escape closes the top overlay.
  - Global layers: toasts (bottom centre), notifications (R-CL-25), drawer and dialogs.
- **States:** light, dark, wide, narrow, sidebar overlay open; data loading (frame renders first); server unreachable (Banner at the top of main). Hover, focus, disabled, empty, live, read-only: n/a.
- **Rules:** pages never set their own outer padding.
- **Accessibility:** landmarks: `nav` (Sidebar), `main`; a "Skip to content" link as the first focusable element; the menu button has `aria-expanded`; focus is visible in both themes; text 4.5:1 in both themes (design system tokens).
- **Acceptance criteria:**
  1. Given Windows switches to dark, then the app switches to the dark theme without a reload.
  2. Given a 360px-wide window, then no page scrolls horizontally except a board's lanes (negative).
  3. Given keyboard use, then the first Tab reaches "Skip to content".
- **Priority:** Must.
- **Questions (decided):** Q-017, Q-018.
