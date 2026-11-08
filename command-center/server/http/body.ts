/**
 * JSON request bodies (architecture §8). POST, PUT and PATCH must say `Content-Type: application/json`,
 * which also makes a browser preflight any cross-origin call, and bodies are capped at 4 MB.
 */
import type { IncomingMessage } from 'node:http'

export const MAX_BODY_BYTES = 4 * 1024 * 1024
const WITH_BODY = new Set(['POST', 'PUT', 'PATCH'])

/** A refusal with its HTTP status and a reason written for Juan. */
export class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Whether this method carries a JSON body that the router reads before the handler runs. */
export function hasBody(method: string | undefined): boolean {
  return WITH_BODY.has(method ?? '')
}

function isJson(contentType: string | undefined): boolean {
  return contentType?.split(';')[0].trim().toLowerCase() === 'application/json'
}

const tooLarge = (limit: number) => new HttpError(413, `That request is too large (the limit is ${limit >= 1024 * 1024 ? `${limit / (1024 * 1024)} MB` : `${limit / 1024} KB`})`)

/**
 * The parsed JSON body; an empty body is `{}`. Throws HttpError 415 without JSON content type, 413 over
 * `limit` bytes and 400 for invalid JSON.
 */
export async function readJson<T = unknown>(req: IncomingMessage, limit = MAX_BODY_BYTES): Promise<T> {
  // A refused body is still read and dropped, so the client gets the answer instead of a reset connection.
  if (!isJson(req.headers['content-type'])) {
    req.resume()
    throw new HttpError(415, 'Command Center only accepts JSON (Content-Type: application/json)')
  }
  if (Number(req.headers['content-length']) > limit) {
    req.resume()
    throw tooLarge(limit)
  }
  const raw = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) chunks.length = 0
      else chunks.push(chunk)
    })
    req.on('end', () => (size > limit ? reject(tooLarge(limit)) : resolve(Buffer.concat(chunks).toString('utf8'))))
    req.on('error', reject)
  })
  try {
    return JSON.parse(raw || '{}') as T
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON')
  }
}
