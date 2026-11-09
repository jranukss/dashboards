import { cache } from '../../data/cache.ts'
import { toast } from '../toasts/useToast.ts'

/** The Assistant's answer to a sent note is a store change a few seconds later; stop looking after this long. */
const GIVE_UP_MS = 5 * 60_000

const messages = () => cache.fields().notebooks?.[0]?.chat?.messages ?? []

/**
 * Call just before sending a note from the command bar. When the Assistant's answer arrives and filed nothing and ends in a
 * question, the "Sent to Weekly sync notes" toast is replaced by "The Assistant has a question" with Open (flows/file-weekly-note.md step 4).
 * `stop` ends the watch (the send failed).
 */
export function watchForQuestion(open: () => void): { stop: () => void } {
  const sentAt = messages().length
  let unsubscribe = () => {}
  const stop = () => {
    unsubscribe()
    clearTimeout(timer)
  }
  const timer = setTimeout(stop, GIVE_UP_MS)
  unsubscribe = cache.subscribe(() => {
    const now = messages()
    const mine = now[sentAt]
    // The week changed under it, or the message failed: nothing to say.
    if (now.length < sentAt || mine?.failed) return stop()
    const answer = now.slice(sentAt + 1).find((m) => m.from === 'assistant')
    if (!answer) return
    stop()
    if (!answer.filed?.length && answer.text.trim().endsWith('?')) toast({ tone: 'info', text: 'The Assistant has a question', action: { label: 'Open', run: open } })
  })
  return { stop }
}
