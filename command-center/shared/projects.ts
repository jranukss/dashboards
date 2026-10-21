/** Project rules both sides share: the colour palette and the least-used pick (Q-035). */
import type { Project, ProjectColor } from './model.ts'

/** The six project colours, in palette order. */
export const PROJECT_COLORS: readonly ProjectColor[] = ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal']

export const PROJECT_NAME_MAX = 60

export const isProjectColor = (value: unknown): value is ProjectColor => PROJECT_COLORS.includes(value as ProjectColor)

/** The colour fewest active projects use; a tie goes to the first in palette order. Archived projects don't count. */
export function leastUsedColor(projects: readonly Pick<Project, 'color' | 'closedAt'>[]): ProjectColor {
  const uses = (color: ProjectColor) => projects.filter((p) => p.closedAt === undefined && p.color === color).length
  return PROJECT_COLORS.reduce((best, color) => (uses(color) < uses(best) ? color : best))
}
