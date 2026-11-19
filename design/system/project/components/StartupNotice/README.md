# StartupNotice

A whole-window notice that does not need the app to load.

**Level:** Organism

**Use:** the three whole-window states of C-HLP-12 to C-HLP-14: "Command Center couldn't start its background helper", "The background helper keeps stopping", "Command Center can't reach its background helper". Buttons: Try again, Copy log path. The helper is the server that serves the app, so when it is down there is no app to show: Electron shows this page from its own files (inline CSS from `tokens.css` and `bundle.css`; no network, no `/api`). Tech lead: the page's buttons need a way to reach main (a preload method beyond `version` and `pickFolder`), or the page is a plain `file://` page that reloads on Try again.

**Content:** an alert icon, an `h1` (the failure), the body from copy.md (reason and "Details are in ‹log path›.", passed as `children`), and the actions (**Try again** primary, **Copy log path** secondary). `reason` and `logPath` are optional extras for a longer reason box and a path row with its own Copy path; the v2 strings do not need them.

**Avoid:** Never a stack trace as the headline; never an empty "Something went wrong".

**You provide:** `title`, `children`, `reason`, `logPath`, `onCopyPath`, `actions`, `icon`.

**States:** Couldn't start, keeps stopping, trying again (Try again `loading`), long reason and long path (wrap), narrow (360px: padding `space-5`, buttons fill the row), light and dark.

**Accessibility:** A `main` landmark; the `h1` is the first thing read; focus starts on Try again so Enter retries. The reason box is a focusable region. After Try again the page announces that Command Center is starting the helper again.
