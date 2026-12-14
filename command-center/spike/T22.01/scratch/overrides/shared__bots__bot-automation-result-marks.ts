// T22.01 spike: automations are left out, so no row carries an automation result mark.
export const automationResultMarks = (): ReadonlyMap<string, never> => new Map()
export const withAutomationResultMarks = <T>(message: T): T => message
