// T22.01 spike: react-i18next's hooks answering in English (ADR-023 decision 6).
import type { ReactNode } from 'react'

function t(key: string, fallbackOrOptions?: string | Record<string, unknown>, options?: Record<string, unknown>): string {
  const fallback = typeof fallbackOrOptions === 'string' ? fallbackOrOptions : (fallbackOrOptions?.defaultValue as string | undefined) ?? key
  const values = typeof fallbackOrOptions === 'object' ? fallbackOrOptions : options
  return fallback.replace(/\{\{(\w+)\}\}/g, (slot, name: string) => (values && Object.hasOwn(values, name) ? String(values[name]) : slot))
}
const i18n = { language: 'en', t }
export const useTranslation = () => ({ t, i18n })
export const Trans = ({ defaults, children }: { defaults?: string; children?: ReactNode }) => children ?? defaults ?? null
export const initReactI18next = { type: '3rdParty', init() {} }
export const I18nextProvider = ({ children }: { children?: ReactNode }) => children
