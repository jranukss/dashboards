# ADR-017 · Packaging: electron-builder, Windows NSIS per-user and macOS dmg, unsigned, no auto-update
Status: accepted (builds: Juan, 2026-11-18; tooling: tech lead) · 2026-11-18 · Expertise: infrastructure, local runtime

## Context
- Juan: a Windows installer (he works on Windows) and a `.dmg` for his Mac. An unsigned local build is fine; there is no Apple Developer account. Building the `.dmg` needs the Mac.
- Orca uses electron-builder 26 with NSIS and dmg, plus signing and notarisation we do not need.

## Decision
- electron-builder 26.18.1 (fixed by T14.01; `npmRebuild: false`; `files` excludes `@anthropic-ai/claude-agent-sdk-*`, the SDK's 327 MB platform binary), with `build/electron-builder.config.cjs`, `npm run dist:win` and `npm run dist:mac`.
- Windows: NSIS, per-user, unsigned, shortcuts. Uninstalling keeps the data folder.
- macOS: dmg, arm64 only (TQ-015 = A, 2026-11-18), with an ad-hoc signature (`identity: '-'`) so Apple Silicon runs it; hardened runtime and notarisation off. Built and opened on Juan's Mac (T19.02).
- The helper entry (`out/host/main.js`) ships in the app. The Windows installer and uninstaller stop the helper first (`--stop-helper`, ADR-020), since a running executable cannot be replaced.
- node-pty's native files are unpacked from asar; the SDK's bundled platform binaries are excluded.
- No auto-update: a new version is a new local build.

## Options considered
- **A (chosen):** electron-builder. Orca's proven path; dmg and NSIS from one config.
- **B:** Electron Forge. Fine too, but nothing from Orca's config carries over.

## Consequences
- An installer copied to another machine shows SmartScreen or Gatekeeper warnings; on the machine that built it, it does not.
- Mac build steps need Juan at the Mac, so those tickets are `with Juan`.
