# Title bar: Orca's own (DQ-024 = B)

Juan, 2026-12-13: copy Orca's custom title bar instead of the native frame. Orca references (521097c8): `src/main/window/presentation/window-title-bar-overlay.ts`, `src/main/window/full-window-options.ts`, `src/renderer/src/app-shell/chrome/sync-title-bar-overlay-colors.ts`, `use-window-controls-overlay.ts`, `main.css` classes `.titlebar`, `.titlebar-no-drag`, `.titlebar-traffic-light-pad`, `.window-controls`. This changes the Electron shell, not the screens.

## What it is
- A 36 px row across the top of the window (`--app-header-height`), `bg` = the shell frame colour (`--worktree-sidebar`: `#f5f5f5` light, `#2a2a2a` dark), 1 px `border-border` under it, `-webkit-app-region: drag`, `user-select: none`. Interactive children are `no-drag`.
- **Windows (and Linux):** `titleBarStyle: 'hidden'` with `titleBarOverlay` (the system's own minimise, maximise, close buttons, so Snap Layouts keep working): `{ color, symbolColor, height: floor((36 - 1) x zoom) }`. Colours must be hex (the overlay cannot read CSS variables): light `#f5f5f5` / `#0a0a0a`, dark `#2a2a2a` / `#f0f0f0` (Orca's defaults); symbol contrast 18.2:1 light, 12.6:1 dark. The renderer re-sends the painted colours on theme change and the height on zoom change (Orca `sync-title-bar-overlay-colors.ts`).
- **macOS:** `titleBarStyle: 'hiddenInset'` with `trafficLightPosition` (copy `TRAFFIC_LIGHT_X` and the centring from `full-window-options.ts`); an 80 px left pad (`.titlebar-traffic-light-pad`, divided by the UI zoom).
- **Content:** left, the app mark (16 px, `aria-hidden`) and "Command Center" in `text-xs text-muted-foreground` (5.0:1 light on `#f5f5f5`, 6.3:1 dark on `#2a2a2a`); the rest is empty drag area. No buttons, no menus. The right edge keeps clear of the overlay: padding-right = the overlay width (`env(titlebar-area-*)` / `navigator.windowControlsOverlay`; Orca's hook is the reference, I did not read it to the end), fallback 138 px (3 x 46, Orca's `.window-controls-btn` width).
- Not in the tab order, not a landmark, not read by screen readers (the page `<title>` and `h1` name the window). OS keys still work (Alt+Space, Win+arrows, double click on the bar maximises).

## What it changes
| Area | Change |
| --- | --- |
| Board header and page headers | **Nothing visible.** The bar sits above the shell card; page headers keep their own row and sticky offsets are relative to the card's scroll area. Anything written as `100dvh` becomes `calc(100dvh - var(--app-header-height))`: the sidebar (T20.15's rule), the drawer, full-height panes. |
| Drawer, sheets, dialogs | Drawer and sheets start at `top: var(--app-header-height)` (Orca does this for its settings sheet), so the bar stays draggable and the window buttons stay reachable. Dialog scrim covers the page area only, not the bar. |
| 360 px (and 320 px zoom) | Vertical budget drops by 36 px: 360 x 600 loses 6%. The top bar of v1's narrow layout (menu button) is **kept below** the title bar, not merged into it (a 36 px bar cannot hold a 44 px touch target). Title bar content at 360: mark only if the name would collide with the overlay (about 222 px free); `minWidth: 360` stays. |
| Docked chat cards | The log's 6 rem floor and the dock's maximum heights (T16.22, T16.26) were measured at 1280 x 700, 1280 x 900, 800 x 600, 360 x 700 and 360 x 600 with no title bar: re-measure; at 360 x 600 and 800 x 600 the log floor must still hold. |
| Whole-window pages (helper "couldn't start", "keeps stopping", "can't reach", update, quit, T20.05/T20.16) | These static HTML pages also need the 36 px drag strip and the overlay padding, or the window cannot be moved or closed from them. They inline Orca's variables and the same `.titlebar` rules. |
| Tray and quit | Unchanged: closing from the overlay is the same as today (Windows: quits, TQ-022 B; macOS: stays in the menu bar). |
| Menu bar | The Windows menu bar stays hidden (`autoHideMenuBar`); `menu.ts` accelerators stay. |
| Electron main | `windowOptions()` in `electron/` gains the options above and the `titleBarOverlay` colours; `main.test.ts` line asserting `{ width: 1440, height: 900, minWidth: 360, title }` is extended. |
| preload | `window.cc` exposes only `version`, `pickFolder`, `focusWindow`, `platform` today: add `setTitleBarOverlay(colors, height)` (and a read of `hasNativeTitleBarOverlay`), per architecture §2. Tech lead decision. |
| Tests | e2e screenshots shift by 36 px; add: drag region present, children `no-drag`, overlay padding at 100% to 200% zoom, theme switch repaints overlay colours, keyboard order unchanged (the bar adds no stop), 360 px has no overlap with the overlay. |

## Accessibility
Contrast of mark name and overlay symbols above. The bar holds nothing Juan must operate, so 44 px targets do not apply to it; the OS draws the window buttons at its own size. Zoom: height follows zoom (`floor(35 x zoom)`). Reduced motion: nothing animates. Risk (not verified here): WCO height and colours cannot follow the high-contrast forced-colours mode; the OS draws them, which is acceptable.
