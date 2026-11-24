/** The dock's marker: the Requests area and Respond both land on the heading of the first card in it. */
export const DOCK = '.cc-session__dock'
const CARD_HEADING = `${DOCK} .cc-prompt__title`

/** The heading of the oldest card in `root`, or null while no card waits. */
export const oldestCardHeading = (root: ParentNode | null): HTMLElement | null => root?.querySelector<HTMLElement>(CARD_HEADING) ?? null
