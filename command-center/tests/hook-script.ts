import { spawn } from 'node:child_process'
import path from 'node:path'
import { scriptFile, writeSupport } from '../server/claude/hooks/install.ts'

/** Runs the written script as Claude does (`node <script> --command-center-hook`, the payload on stdin). */
export function runScript(dataDir: string, stdin: string, env: NodeJS.ProcessEnv = {}): Promise<{ code: number | null; stdout: string; stderr: string; ms: number }> {
  return new Promise((resolve, reject) => {
    const started = performance.now()
    const child = spawn(process.execPath, [scriptFile(dataDir), '--command-center-hook'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, stderr, ms: performance.now() - started }))
    child.stdin.end(stdin)
  })
}

/** A data folder with the script and its config for `port`, under `root`. */
export async function dataFolder(root: string, name: string, port: number): Promise<string> {
  const dataDir = path.join(root, name)
  await writeSupport(dataDir, port)
  return dataDir
}
