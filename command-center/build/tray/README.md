# Tray images

Byte-for-byte copies of `handoff/v2/tray/` (the designer's images, TR-037; spec `handoff/v2/screens/tray-and-quit.md`, "Images"). Re-copy all 8 files when the designer changes them: `build/trayAssets.test.ts` fails when a copy differs.

The repo ignores `*.png`: add changed files with `git add -f`. `electron-builder` ships this folder as `resources/tray/` (`extraResources`), plain files outside the asar, for `nativeImage.createFromPath` (T20.08, T20.09).
