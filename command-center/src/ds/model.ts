/** Helpers the CC components share, from bundle.js (1792460871-f248). The status vocabulary lives in shared/. */
import type { ProjectColor, Status } from '../../shared/model.ts'
import { isStatus } from '../../shared/status.ts'

export type { ProjectColor, Status }
export { isStatus, STATUSES, STATUS_LABEL } from '../../shared/status.ts'

/** The project colours in palette order. */
export const projectColors: readonly ProjectColor[] = ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal']

/** A project colour name becomes its token; any other string is used as a CSS colour; none is cobalt. */
export function projectColor(color?: string) {
  if (!color) return 'var(--project-cobalt)'
  return (projectColors as readonly string[]).includes(color) ? `var(--project-${color})` : color
}

export function statusColor(s: string) {
  return `var(--status-${isStatus(s) ? s : 'pending'})`
}

/** Joins the truthy class names. */
export function cx(...names: Array<string | false | null | undefined>) {
  return names.filter(Boolean).join(' ')
}
