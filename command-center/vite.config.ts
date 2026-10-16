import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { commandCenterApi } from './server/api.ts'

// `vite build --mode single` inlines everything into one HTML file (used to share the prototype).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), commandCenterApi(import.meta.dirname), ...(mode === 'single' ? [viteSingleFile()] : [])],
  base: './',
  server: { port: 5280, host: '127.0.0.1', watch: { ignored: ['**/data/**'] } },
}))
