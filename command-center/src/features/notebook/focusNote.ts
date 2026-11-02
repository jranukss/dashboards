/**
 * Where focus goes when a note leaves the place it was edited in (it moved to another client, or Undo brought it back):
 * onto its Edit pen wherever it shows now. Each notes grid registers a function that focuses a note it holds.
 */
type Focuser = (noteId: string) => boolean

const grids = new Set<Focuser>()
const TRIES = 20

export function registerNotes(focuser: Focuser) {
  grids.add(focuser)
  return () => void grids.delete(focuser)
}

/** Focuses the note's pen once a grid shows it; the page may need a frame or two to draw the change first. */
export function focusNote(noteId: string) {
  let tries = 0
  const attempt = () => {
    if (Array.from(grids).some((focuser) => focuser(noteId)) || ++tries >= TRIES) return
    requestAnimationFrame(attempt)
  }
  requestAnimationFrame(attempt)
}
