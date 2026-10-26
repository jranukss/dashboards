# AppShell

The page frame: sidebar on the left, the page in a padded main column; below 768px the sidebar goes behind a menu button.

**Level:** Template

**Use:** Every screen is an AppShell with a Sidebar and page content. `theme` pins light or dark for one screen (the app follows Windows, Q-017). Page-level banners go in `banner`, above the content.

**Avoid:** Pages never set their own outer padding.

**You provide:** `sidebar`, `children`, `banner`, `theme`, `title`, `menuOpen`, `onMenuToggle`.

**States:** Light, dark, wide, narrow (top bar with Menu; sidebar as an overlay), menu open, light and dark.

**Accessibility:** A "Skip to content" link is the first focusable element; `nav` + `main#cc-main`; the menu button has `aria-expanded`. The narrow top bar is a `<header>` (banner landmark). Gallery note: the build shows AppShell in iframes of `/__ds?shell=wide|narrow|open` (dev only), because it is a full-page frame.
