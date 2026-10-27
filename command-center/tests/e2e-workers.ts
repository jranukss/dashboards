/** Playwright's worker count from CC_E2E_WORKERS; undefined (Playwright's default) when unset or not a positive whole number. */
export function e2eWorkers(value: string | undefined): number | undefined {
  const count = Number(value)
  return Number.isInteger(count) && count > 0 ? count : undefined
}
