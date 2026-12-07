/** Who may call main from the page (architecture §2.3): only a frame of the helper's own origin. */

/** True when the IPC `event` comes from a frame whose url is on `origin`. `origin` is undefined until the helper is known; then nothing is. */
export function fromOrigin(event: unknown, origin: string | undefined): boolean {
  const url = (event as { senderFrame?: { url?: unknown } | null } | null)?.senderFrame?.url
  if (!origin || typeof url !== 'string') return false
  try {
    return new URL(url).origin === origin
  } catch {
    return false
  }
}
