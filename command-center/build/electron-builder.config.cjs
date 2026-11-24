/**
 * `npm run dist:win` and `npm run dist:dir` (T14.07; plan/v2/architecture.md §2.2, ADR-017). The app is
 * what electron-vite built into out/ (main, the helper entry host.js, the preload and the renderer) plus
 * its runtime dependencies. Unsigned, per-user installer. icon.ico and icon.icns are public/favicon.svg
 * rendered at 16 to 1024 px; installer.nsh stops the background helper before an install or uninstall (T20.03); tray/ holds the designer's tray images (see tray/README.md).
 */
module.exports = {
  appId: 'local.commandcenter.app',
  productName: 'Command Center',
  directories: { output: 'release', buildResources: 'build' },
  files: [
    'out/**',
    'package.json',
    'node_modules/**',
    // The SDK's own platform binary (327 MB) is never used: the app always passes pathToClaudeCodeExecutable.
    '!node_modules/@anthropic-ai/claude-agent-sdk-*/**',
  ],
  // node-pty is an N-API prebuild (no rebuild), but its files must be real files to be loaded (T17.01).
  asarUnpack: ['**/node_modules/node-pty/**'],
  // Plain files beside the asar: nativeImage.createFromPath reads resources/tray/<file> (T20.08, T20.09).
  extraResources: [{ from: 'build/tray', to: 'tray' }],
  npmRebuild: false,
  win: { target: 'nsis' },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, include: 'build/installer.nsh' },
}
