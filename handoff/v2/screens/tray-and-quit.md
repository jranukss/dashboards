# Tray, attention and quit

- **Artboard (canvas page Redesign):** "App · Tray and quit" (images, menu, attention states, Dock badge, the confirm, closing the window). Also "App · Background helper" (the Settings → Machine button) and "App · Session dialogs" #4 (the confirm).
- **Files you ship:** `../tray/` (8 images, below). Source and generator: `design/tray/make-tray-icons.py`; contrast: `design/tray/contrast.txt`; look at `design/tray/preview.png`.
- **Requirements:** `plan/v2/adr/ADR-021-tray-and-attention.md`, TR-037, `product/v2/flows/background-helper.md`; Juan's answers 2026-11-19: TQ-019 = C, TQ-022 = B, Q-062 = A, Q-063 = B. Copy C-HLP-21 to C-HLP-28 (proposed, see Copy).
- **Native UI:** the tray, its menu, tooltip, Dock badge and menu-bar item are drawn by the OS. No design-system component is involved except the confirm (`Dialog`). What is specified here is what they say, in what order, and which image shows when.

## Images

| File | Platform | Use | Sizes |
| --- | --- | --- | --- |
| `tray.ico` | Windows | rest | 16, 20, 24, 32 px (100%, 125%, 150%, 200%), PNG inside |
| `tray-attention.ico` | Windows | attention | same |
| `trayTemplate.png`, `trayTemplate@2x.png` | macOS | rest. Black with alpha. Name ends in `Template`, and also call `setTemplateImage(true)`. | 16 and 32 px |
| `tray-attention-light.png` (+`@2x`) | macOS | attention on a light menu bar. Not a template. | 16 and 32 px |
| `tray-attention-dark.png` (+`@2x`) | macOS | attention on a dark menu bar. Not a template. | 16 and 32 px |

- **The mark:** a rounded tile with a prompt chevron and cursor bar. One geometry for every file. Windows: blue tile `#4a6df0`, white glyph. It holds 3:1 on a light (`#f3f3f3`) and a dark (`#202020`) taskbar, so there is one file for both. macOS: the tile is solid and the glyph is a hole, so the OS tint shows through.
- **Attention:** a dot at the top right, 13/32 of the width. Windows: amber `#f59e0b` inside a dark `#1b1b1f` ring (the ring keeps it 3:1 or better on every background). macOS: amber with a gap between dot and tile; `#b45309` on a light bar, `#fbbf24` on a dark bar. The dot appearing is a shape change, and the tooltip and the menu's first row say the same in words, so colour is never the only signal (WCAG 1.4.1, 1.4.11).
- **Swap rule on macOS:** pick `tray-attention-light` or `-dark` from `nativeTheme.shouldUseDarkColors` (the menu bar follows the system appearance) and swap again on `nativeTheme` `updated`. Plain uses the template image. If an attention image fails to load, keep the plain one (ADR-021).
- **Windows icons are not recoloured by the system.** In Windows contrast themes the blue tile keeps its colours; its white glyph on blue stays 4.4:1.
- The attention image is only ever the plain image plus the dot; the glyph does not move (same placement in both).
- Windows hides new tray icons in the overflow flyout until Juan pins them (T19.01 asks him). Nothing in the design depends on it being pinned; the attention state is also in Home, the board and the sidebar.

## Tooltip and menu

| Part | Rest | Waiting for Juan | Finished, not seen |
| --- | --- | --- | --- |
| Tooltip | "Command Center" (C-HLP-21) | "Command Center · ‹n› waiting for you" (C-HLP-22; n=1 "1 waiting for you") | "Command Center · Claude finished" (C-HLP-23) |
| Menu, first row | none; or while Claude works: "‹n› Claude sessions working" | "‹n› waiting for you" | "Claude finished" |

- Menu, top to bottom: status row (C-HLP-24, disabled, only when it has text; the highest of waiting, finished, working), separator, **Open Command Center** (C-HLP-25), separator, **Quit and stop Claude…** (C-HLP-26), **Quit** (C-HLP-27). Same on both platforms (assumed; DQ-014 holds Orca's alternative of no status row, DQ-017 the picture itself).
- macOS only: tooltip on Quit and stop Claude: "Also stops every Claude session. Quit alone leaves them working." (C-HLP-28).
- Windows: left click runs Open, right click opens the menu. macOS: a click opens the menu. Open is always enabled; with no window it runs the `ensureHelper()` step first.
- Keyboard (OS behaviour, nothing to build): Windows reaches the icon with Win+B, then arrows and Enter (Open) or the Menu key / Shift+F10 (menu). macOS reaches the menu bar with Ctrl+F8.
- The app menu has the same two commands with the same words (File → Quit and stop Claude…, Quit; on Windows "Exit" is not used: the label is "Quit" on both).

## Attention rule (designer's reading; the product owner confirms)
| State | Icon | Dock badge (macOS) | Clears when |
| --- | --- | --- | --- |
| Nothing waits, nothing finished unseen | plain | none | n/a |
| Something waits for Juan (the set the Machine row and sidebar count) | attention | the count (1 to 99, then "99+"), empty text at 0 | He answers it, or it is stopped or closed by him |
| A turn finished while the window was not visible or not focused | attention | unchanged (the badge counts waiting only) | The window is shown or focused |

Claude working alone never changes the icon (quiet by default). The Dock badge is not announced by the OS on its own, so the same count lives in Home, the sidebar and the tray menu.

## Quit and stop Claude (the confirm)
- **Entry points:** tray menu, app menu, Settings → Machine (button **Quit and stop Claude**, secondary, small, between Stop background helper and Copy path).
- **From the tray or app menu:** bring the window forward (restore if minimised; create it on macOS if closed), then open the dialog. Cancel leaves everything as it was.
- **Dialog:** `Dialog` `role="alertdialog"`, size `confirm`, focus on Cancel, Escape cancels. Title "Quit and stop Claude?"; body "‹n› Claude sessions stop now, then Command Center quits. Their conversations are kept, and each one continues when you send it a message." (n=1: "1 Claude session stops now, then Command Center quits. Its conversation is kept, and it continues when you send it a message."), plus when requests wait "‹k› requests waiting for your answer are cancelled; Claude asks again when it continues." Buttons: Cancel (ghost), **Stop and quit** (danger).
- **Nothing working or waiting:** no dialog, it quits at once (assumed, DQ-015; the alternative body for always-ask is drawn).
- **After confirm:** every Claude process stops, sessions that were working or waiting show C-HLP-10, the app quits, no fresh helper starts.
- **Busy:** after Stop and quit the button shows `loading` until the window closes. If a Claude process will not stop within the helper's own limit, the dialog stays with the button back and an inline `error` "Couldn't stop everything. Try again." (proposed; the tech lead says how long the limit is).

## Closing the window (both are Orca's defaults, TQ-022 = B)
| | Windows | macOS |
| --- | --- | --- |
| Close the window (X, Alt+F4 / red button, Cmd+W) | The app quits; the tray goes; Claude keeps working. Nothing alerts Juan until he opens the app. No dialog, no notice. | The window closes; the app stays (menu bar, Dock). Attention, badge and notifications keep working. |
| Quit | Same as closing | The app quits; Claude keeps working |
| Quit and stop Claude | Confirm, stop, quit | Confirm, stop, quit |

Open on macOS with no window creates it on the last route (ADR-021). Reopening on either system shows everything where Claude got to (flows/background-helper.md §1).

## States
Plain; attention (waiting); attention (finished); working (menu row only); light and dark bar or taskbar; 100% to 200% scale; macOS with the window closed; confirm: waiting requests, one session, many sessions, busy, failed.

## Responsive and keyboard
Native UI has no breakpoints. The confirm is a `Dialog`: at 360px it becomes a bottom sheet with buttons filling the row (Dialog README). Keyboard in the dialog: Tab cycles Cancel, Stop and quit (and the dialog's Close); Enter on Cancel closes; Escape cancels.

## Copy (all proposed until the product owner assigns IDs; CR-V2-06 and CR-V2-07)
C-HLP-21 to C-HLP-24 tooltips and status row; C-HLP-25 to C-HLP-27 menu; C-HLP-28 macOS tooltip; C-HLP-18 revised (title, body, button). No string says "paused" and none says "minimise to tray" (there is no such behaviour).
