/**
 * The only thing the page gets from Electron (architecture §2): `window.cc`. `pickFolder` comes in T14.05. `platform` says which
 * modifier the area keys use (Cmd on darwin).
 * The version arrives as a launch argument from windowOptions(), because a sandboxed preload cannot read `app`.
 */
import { contextBridge } from 'electron'

const version = process.argv.find((arg) => arg.startsWith('--cc-version='))?.slice('--cc-version='.length) ?? ''

contextBridge.exposeInMainWorld('cc', { version, platform: process.platform })
