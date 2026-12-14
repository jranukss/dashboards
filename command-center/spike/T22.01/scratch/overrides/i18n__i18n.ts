// T22.01 spike: Orca's translate() answering with the English fallback (ADR-023 decision 6).
export function translate(_key: string, fallback: string, options?: Record<string, unknown>): string {
  const template = options?.count === 1 && typeof options.defaultValue_one === 'string' ? options.defaultValue_one : fallback
  return template.replace(/\{\{(\w+)\}\}/g, (slot, name: string) => (options && Object.hasOwn(options, name) ? String(options[name]) : slot))
}
export const i18n = { language: 'en', languages: ['en'], isInitialized: true, t: translate, on() {}, off() {}, store: { on() {} } }
export const getTranslationScope = (): string => 'en'
export const subscribeTranslationScope = (): (() => void) => () => {}
export const getIntlLocale = (): string => 'en-US'
export const getIntlLocaleForCopy = (): string => 'en-US'
