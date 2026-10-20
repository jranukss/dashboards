# AgendaPanel

The rest of today's meetings from Google Calendar: the next one as a callout, then the list.

**Level:** Organism

**Use:** Home's side column. The source line says how fresh the list is.

**Avoid:** No meeting prep. Never blocks Home while refreshing.

**You provide:** `meetings` (MeetingRow props), `title`, `source`, `state` (`ok` · `stale` · `unavailable` · `disconnected`), `refreshing`, `onRefresh`, `loading`.

**States:** Default, refreshing (icon spins, `aria-busy`), empty ("No more meetings today."), stale (alert icon on the source line), unavailable, not connected, loading, light and dark.

**Accessibility:** `section` labelled by its heading; the source line updates politely.
