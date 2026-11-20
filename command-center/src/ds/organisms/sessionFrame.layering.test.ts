import { expect, test } from 'vitest'
import composer from './Composer.tsx?raw'
import sessionHeader from './SessionHeader.tsx?raw'
import sessionLog from './SessionLog.tsx?raw'

// Layering (AC 12 of T16.09): the design system never reaches into data or features.
const sources = { Composer: composer, SessionHeader: sessionHeader, SessionLog: sessionLog }

for (const [name, source] of Object.entries(sources)) {
  test(`T16.09 ${name} imports nothing from src/data or src/features`, () => {
    const specifiers = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1])
    expect(specifiers.length).toBeGreaterThan(0)
    expect(specifiers.filter((s) => /(^|\/)(data|features|server|shared)(\/|$)/.test(s))).toEqual([])
  })
}
