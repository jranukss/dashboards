/**
 * The recent output of one terminal (architecture §5.2): at most `limit` bytes, oldest dropped first, so a pane that
 * connects late is given what scrolled by last. Chunks are kept whole until one has to be cut.
 */

/** How much output a terminal keeps for a pane that reconnects (1 MB). */
export const RING_BYTES = 1024 * 1024

export interface Ring {
  push(chunk: string): void
  /** Everything kept, oldest first. */
  text(): string
  /** How many bytes (UTF-8) are kept. */
  readonly size: number
}

export function createRing(limit = RING_BYTES): Ring {
  const chunks: { text: string; bytes: number }[] = []
  let size = 0
  return {
    push(chunk) {
      if (!chunk) return
      chunks.push({ text: chunk, bytes: Buffer.byteLength(chunk) })
      size += chunks.at(-1)!.bytes
      while (size > limit && chunks.length > 1) size -= chunks.shift()!.bytes
      const only = chunks[0]!
      if (size > limit) {
        // One chunk alone is over the limit: keep its end, cut on a character boundary.
        const tail = Buffer.from(only.text).subarray(only.bytes - limit).toString('utf8').replace(/^�+/, '')
        chunks[0] = { text: tail, bytes: Buffer.byteLength(tail) }
        size = chunks[0].bytes
      }
    },
    text: () => chunks.map((c) => c.text).join(''),
    get size() {
      return size
    },
  }
}
