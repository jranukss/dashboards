declare const __APP_VERSION__: string | undefined

/** The app's version, written into the builds by electron.vite.config.ts; unit tests run without it. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev'
