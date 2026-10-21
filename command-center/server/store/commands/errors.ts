import type { Task } from '../../../shared/model.ts'

/** A command refused for its input: 400 with a reason written for Juan. */
export class Refused extends Error {}

/** A command whose expectation no longer holds: 409 with the records as they are now (ADR-003). */
export class Conflict extends Error {
  readonly current: Task[]
  constructor(current: Task[]) {
    super('The data changed since the command was made')
    this.current = current
  }
}
