import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { commandCenterApi } from './server/api.ts'

// Prototype only: the folders Claude has worked in, snapshotted from GET /api/claude-projects.
const snapshotFile = path.join(import.meta.dirname, 'data', 'claude-projects.json')

// `vite build --mode single` inlines everything into one HTML file (used to share the prototype).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), commandCenterApi(import.meta.dirname), ...(mode === 'single' ? [viteSingleFile()] : [])],
  define: {
    __CLAUDE_PROJECTS__: mode === 'single' && existsSync(snapshotFile) ? readFileSync(snapshotFile, 'utf8') : 'undefined',
  },
  base: './',
  server: { port: 5280, host: '127.0.0.1', watch: { ignored: ['**/data/**'] } },
}))
