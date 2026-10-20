import { createServer } from 'node:net'

/** A TCP port nothing is listening on right now, picked by the OS. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })
}

/**
 * The port for this run: `CC_PORT` when set, else a free one. It is written back to `CC_PORT` so
 * Playwright's workers, which load the config again, get the same port.
 */
export async function runPort(): Promise<number> {
  const port = Number(process.env.CC_PORT) || (await freePort())
  process.env.CC_PORT = String(port)
  return port
}
