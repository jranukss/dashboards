// T22.01 spike harness: not the app's vite.config (that one starts the helper API and writes Claude's hooks). Run it with
//   ORCA_CLONE=<orca clone> npx vite --config spike/T22.01/scratch/vite.config.mjs --port 5291
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { join, sep } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { orcaChat, ORCA } from './orca-plugin.mjs'

const app = join(import.meta.dirname, '../../..')
const slash = (path) => path.split(sep).join('/')

// Orca's main.css, with its relative and package imports made absolute so Tailwind's own resolver finds them from here.
const assets = `${ORCA}/src/renderer/src/assets`
const generated = join(import.meta.dirname, '.generated')
mkdirSync(generated, { recursive: true })
const dropped = ["@import '@xterm/xterm/css/xterm.css';", "@import './terminal.css';"]
const css = readFileSync(`${assets}/main.css`, 'utf8')
  .split('\n')
  .filter((line) => !dropped.includes(line))
  .join('\n')
  .replace("@import 'tw-animate-css';", `@import '${slash(join(import.meta.dirname, 'node_modules/tw-animate-css/dist/tw-animate.css'))}';`)
  .replaceAll("url('./fonts/", `url('/@fs/${assets}/fonts/`)
  .replace("@import './text-shimmer.css';", `@import '${assets}/text-shimmer.css';`)
  .replace("@import '../../../shared/styles/scrollbar-sleek.css';", `@import '${ORCA}/src/shared/styles/scrollbar-sleek.css';`)
writeFileSync(join(generated, 'orca-main.css'), css)

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: join(import.meta.dirname, '.generated/vite-cache'),
  tsconfig: join(import.meta.dirname, 'tsconfig.json'),
  plugins: [orcaChat(), react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^@orca\//, replacement: `${ORCA}/src/` },
      { find: /^react-i18next$/, replacement: join(import.meta.dirname, 'react-i18next-shim.ts') }
    ]
  },
  server: { host: '127.0.0.1', strictPort: true, fs: { allow: [app, ORCA, join(app, '..')] } },
  optimizeDeps: { force: true }
})
