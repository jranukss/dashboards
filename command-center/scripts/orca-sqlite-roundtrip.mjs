// T22.01 spike (ADR-023 "Journal storage"): does node:sqlite open, write and reopen a journal database
// from the helper's runtime (Electron 45 run as Node) on this machine? Run it twice: the second run must print
// the rows the first one wrote.
//
//   ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron.exe scripts/orca-sqlite-roundtrip.mjs [folder] [rows]
//
// The database lives in <folder> (default: a folder under the OS temp folder named for CC_HOST_PIPE), never in Juan's data.
// Settings follow Orca's journal (src/main/native-chat/agent-session-journal/database/): WAL, synchronous NORMAL, small pages.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'

const folder = process.argv[2] ?? join(tmpdir(), `cc-sqlite-${process.env.CC_HOST_PIPE ?? 'spike'}`)
const rows = Number(process.argv[3] ?? 10_000)
mkdirSync(folder, { recursive: true })
const file = join(folder, 'chat-journal.sqlite')
const ms = (since) => Math.round(performance.now() - since)

console.log(`runtime: node ${process.versions.node}, electron ${process.versions.electron ?? 'none'}, sqlite ${new DatabaseSync(':memory:').prepare('select sqlite_version() as v').get().v}`)
const db = new DatabaseSync(file)
db.exec('PRAGMA page_size=512; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;')
console.log(`journal_mode: ${db.prepare('PRAGMA journal_mode').get().journal_mode}`)
db.exec('CREATE TABLE IF NOT EXISTS journal (session_id TEXT NOT NULL, seq INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (session_id, seq)) WITHOUT ROWID')

const before = db.prepare('SELECT count(*) AS n, max(seq) AS last FROM journal').get()
console.log(`found from earlier runs: ${before.n} rows, last seq ${before.last ?? 'none'}`)
if (before.n > 0) {
  const sample = db.prepare('SELECT seq, kind, length(body) AS bytes FROM journal ORDER BY seq LIMIT 1').get()
  const tail = db.prepare('SELECT seq, kind, body FROM journal ORDER BY seq DESC LIMIT 1').get()
  console.log(`first row: seq ${sample.seq} ${sample.kind} ${sample.bytes} bytes; last row: seq ${tail.seq} ${tail.kind} ${JSON.parse(tail.body).text.slice(0, 40)}`)
}

const start = (before.last ?? -1) + 1
const insert = db.prepare('INSERT INTO journal (session_id, seq, kind, body) VALUES (?, ?, ?, ?)')
const kinds = ['text', 'tool', 'tool-result', 'permission']
let t = performance.now()
db.exec('BEGIN')
for (let i = 0; i < rows; i++) insert.run('s-spike', start + i, kinds[i % kinds.length], JSON.stringify({ text: `run row ${start + i} ${'x'.repeat(180)}`, at: Date.now() }))
db.exec('COMMIT')
console.log(`wrote ${rows} rows in one transaction: ${ms(t)} ms`)

t = performance.now()
db.exec('BEGIN')
for (let i = 0; i < 200; i++) {
  insert.run('s-spike', start + rows + i, 'text', JSON.stringify({ text: `single ${i}` }))
  db.exec('COMMIT')
  db.exec('BEGIN')
}
db.exec('COMMIT')
console.log(`wrote 200 rows one commit each (live deltas): ${ms(t)} ms`)

t = performance.now()
const all = db.prepare('SELECT seq, kind, body FROM journal WHERE session_id = ? ORDER BY seq').all('s-spike')
console.log(`read back ${all.length} rows: ${ms(t)} ms`)
t = performance.now()
const page = db.prepare('SELECT seq, body FROM journal WHERE session_id = ? AND seq > ? ORDER BY seq LIMIT 200').all('s-spike', start + rows - 100)
console.log(`range read of ${page.length} rows by key: ${ms(t)} ms`)

const worker = new Worker(
  `const { parentPort, workerData } = require('node:worker_threads'); const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(workerData.file, { readOnly: true }); parentPort.postMessage(db.prepare('SELECT count(*) AS n FROM journal').get().n); db.close()`,
  { eval: true, workerData: { file } }
)
const fromWorker = await new Promise((resolve, reject) => {
  worker.once('message', resolve)
  worker.once('error', reject)
})
console.log(`a worker thread opened it read-only and counted ${fromWorker} rows`)

db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
db.close()
console.log(`closed; file ${statSync(file).size} bytes at ${file}`)
