import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { loadConfig } from './server/config.ts'
import { commandCenterApi } from './server/vite-plugin.ts'

// Prototype only: the folders Claude has worked in, snapshotted from GET /api/claude-projects.
const snapshotFile = path.join(import.meta.dirname, 'data', 'claude-projects.json')

// `vite build --mode single` inlines everything into one HTML file (used to share the prototype).
export default defineConfig(({ mode, isSsrBuild }) => ({
  plugins: [react(), tailwindcss(), commandCenterApi(import.meta.dirname, undefined, { hooks: true, calendar: true, accountChecks: true }), ...(mode === 'single' ? [viteSingleFile()] : [])],
  define: {
    __CLAUDE_PROJECTS__: mode === 'single' && existsSync(snapshotFile) ? readFileSync(snapshotFile, 'utf8') : 'undefined',
  },
  // Absolute asset URLs, so a deep link such as /projects/x finds /assets/…; `--mode single` keeps './' until T13.05 removes it.
  base: mode === 'single' ? './' : '/',
  // The server build (dist-server/) needs no copy of public/.
  build: { copyPublicDir: !isSsrBuild },
  // `npm run dev -- --port N` overrides CC_PORT. strictPort: a taken port fails instead of moving (one port per worktree).
  server: { port: loadConfig(import.meta.dirname).port, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/data/**'] } },
}))
