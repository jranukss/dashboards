/** Router state `{ focus }` says where the page puts focus when it opens (Respond, a session just started). */
export type OpenFocus = 'card' | 'composer'

/** What Respond passes when it opens a session: the oldest card's heading. */
export const RESPOND_STATE: { focus: OpenFocus } = { focus: 'card' }

/**
 * Where focus goes once the session page has what it needs: Respond lands on the oldest card's heading (never on Allow once, so a second Enter
 * approves nothing). With no card waiting (a plain-text question, a stopped session, a card answered meanwhile) it lands in the message box,
 * which is where Juan answers those. Anything else opens on the title.
 */
export function respondFocus(state: unknown, cards: number): 'card' | 'composer' | 'title' {
  const focus = state && typeof state === 'object' ? (state as { focus?: unknown }).focus : undefined
  if (focus === 'composer') return 'composer'
  if (focus === 'card') return cards > 0 ? 'card' : 'composer'
  return 'title'
}
