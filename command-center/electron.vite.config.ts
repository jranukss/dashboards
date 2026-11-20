/**
 * `npm run app:dev` and `npm run app:build` (T14.02). Three builds into out/: the main process and
 * the helper (two entries, one folder, so main finds host.js beside itself), the preload script, and
 * the renderer (the same index.html and React app as `npm run dev`, without the API plugin: the
 * helper serves the API). Versions are pinned in plan/v2/architecture.md §2.2.
 */
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'electron-vite'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const { version } = JSON.parse(readFileSync(path.join(import.meta.dirname, 'package.json'), 'utf8')) as { version: string }
const root = import.meta.dirname

export default defineConfig(({ mode }) => ({
  main: {
    // The scripted fake SDK is bundled for `app:dev` and for builds that ask for it (e2e:app); a plain `app:build` leaves it out (T15.03).
    define: { __APP_VERSION__: JSON.stringify(version), __CC_FAKE_SDK__: JSON.stringify(mode === 'development' || process.env.CC_BUNDLE_FAKE_SDK === '1') },
    build: {
      rolldownOptions: {
        input: { index: path.join(root, 'electron/main.ts'), host: path.join(root, 'host/main.ts') },
        output: { format: 'es', entryFileNames: '[name].js' },
      },
    },
  },
  preload: {
    build: {
      // A sandboxed preload must be CommonJS.
      rolldownOptions: {
        input: { preload: path.join(root, 'electron/preload.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root,
    plugins: [
      react(),
      tailwindcss(),
      // Absolute asset URLs, so a deep link such as /projects/x finds /assets/… (as in vite.config.ts). electron-vite forces './' in production builds, for file:// pages; ours come from the helper's http origin.
      { name: 'cc-absolute-base', config: () => ({ base: '/' }) },
    ],
    server: { host: '127.0.0.1', watch: { ignored: ['**/data/**'] } },
    build: { rolldownOptions: { input: path.join(root, 'index.html') } },
  },
}))
