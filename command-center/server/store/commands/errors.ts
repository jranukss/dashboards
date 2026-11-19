import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import type { StoreFields } from '../../../shared/commands.ts'

/** A command refused for its input: 400 with a reason written for Juan. */
export class Refused extends Error {}

/** A command whose expectation no longer holds: 409 with the records as they are now (ADR-003). */
export class Conflict extends Error {
  readonly current: Task[]
  readonly projects?: Project[]
  readonly sessions?: ClaudeSession[]
  readonly fields?: StoreFields
  constructor(current: Task[], others: { projects?: Project[]; sessions?: ClaudeSession[]; fields?: StoreFields } = {}) {
    super('The data changed since the command was made')
    this.current = current
    this.projects = others.projects
    this.sessions = others.sessions
    this.fields = others.fields
  }
}
