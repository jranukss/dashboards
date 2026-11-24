declare const __APP_VERSION__: string | undefined

/** The app's version, written into the builds by electron.vite.config.ts; unit tests run without it. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev'

/** The version the helper reports in `hello` and `GET /api/host`. `CC_HOST_VERSION_OVERRIDE` (tests and QA only) stands in for a helper of an older build. */
export const helperVersion = (env: NodeJS.ProcessEnv = process.env): string => env.CC_HOST_VERSION_OVERRIDE || APP_VERSION
