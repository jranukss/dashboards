import type { IncomingMessage } from 'node:http'
import { Readable } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { HttpError, MAX_BODY_BYTES, hasBody, readJson } from './body.ts'

const MB = 1024 * 1024

/** A request whose body arrives in these chunks. */
function req(chunks: (string | Buffer)[], headers: Record<string, string> = { 'content-type': 'application/json' }): IncomingMessage & { drained: () => boolean } {
  const stream = Readable.from(chunks.map((c) => Buffer.from(c)))
  let ended = false
  stream.on('end', () => (ended = true))
  return Object.assign(stream, { method: 'POST', headers, drained: () => ended }) as unknown as IncomingMessage & { drained: () => boolean }
}

async function refusal(promise: Promise<unknown>): Promise<HttpError> {
  const e = await promise.then(
    () => undefined,
    (err: unknown) => err,
  )
  expect(e).toBeInstanceOf(HttpError)
  return e as HttpError
}

describe('readJson', () => {
  it('parses a JSON body, in chunks', async () => {
    expect(await readJson(req(['{"a":', '[1,2]}']))).toEqual({ a: [1, 2] })
  })

  it('accepts a charset and any case in the content type', async () => {
    expect(await readJson(req(['[]'], { 'content-type': 'Application/JSON; charset=utf-8' }))).toEqual([])
  })

  it('reads an empty body as {}', async () => {
    expect(await readJson(req([]))).toEqual({})
  })

  it.each([['text/plain'], ['application/x-www-form-urlencoded'], ['multipart/form-data; boundary=x'], ['application/jsonp']])('answers 415 for Content-Type %s (AC 5)', async (type) => {
    expect((await refusal(readJson(req(['{}'], { 'content-type': type })))).status).toBe(415)
  })

  it('answers 415 when there is no Content-Type', async () => {
    expect((await refusal(readJson(req(['{}'], {})))).status).toBe(415)
  })

  it('answers 413 for a 5 MB body, read to the end so the client gets the answer (AC 4)', async () => {
    const r = req([`["${'x'.repeat(5 * MB)}"]`])
    expect((await refusal(readJson(r))).status).toBe(413)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(r.drained()).toBe(true)
  })

  it('answers 413 from Content-Length before reading', async () => {
    const r = req(['{}'], { 'content-type': 'application/json', 'content-length': String(5 * MB) })
    expect((await refusal(readJson(r))).status).toBe(413)
  })

  it('caps at 4 MB: exactly 4 MB is read, one byte more is refused', async () => {
    const json = (size: number) => `"${'x'.repeat(size - 2)}"`
    expect(((await readJson(req([json(MAX_BODY_BYTES)]))) as string).length).toBe(MAX_BODY_BYTES - 2)
    expect((await refusal(readJson(req([json(MAX_BODY_BYTES + 1)])))).status).toBe(413)
  })

  it('answers 400 for invalid JSON', async () => {
    expect((await refusal(readJson(req(['{"a":'])))).status).toBe(400)
  })
})

describe('hasBody', () => {
  it('is true for POST, PUT and PATCH only', () => {
    expect(['POST', 'PUT', 'PATCH', 'GET', 'HEAD', 'DELETE', undefined].map(hasBody)).toEqual([true, true, true, false, false, false, false])
  })
})
