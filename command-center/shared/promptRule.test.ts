import { describe, expect, it } from 'vitest'
import { ruleWords } from './promptRule.ts'

const add = (rules: object[], destination = 'localSettings', behavior = 'allow') => ({ type: 'addRules', rules, behavior, destination })

describe('T16.03 the rule Always allow saves, in words', () => {
  it('a command rule is the command, and the scope names where Claude Code saves it', () => {
    expect(ruleWords([add([{ toolName: 'Bash', ruleContent: 'npm test' }])])).toEqual({ rule: 'npm test', scope: "this folder's local Claude settings" })
    expect(ruleWords([add([{ toolName: 'Bash', ruleContent: 'ls' }], 'projectSettings')])?.scope).toBe("this folder's shared Claude settings")
    expect(ruleWords([add([{ toolName: 'Bash', ruleContent: 'ls' }], 'userSettings')])?.scope).toBe('your Claude settings for every project')
    expect(ruleWords([add([{ toolName: 'Bash', ruleContent: 'ls' }], 'session')])?.scope).toBe('this session only')
  })

  it('another tool names itself, with its content when it has one; folders are named', () => {
    expect(ruleWords([add([{ toolName: 'WebFetch', ruleContent: 'domain:example.com' }, { toolName: 'Read' }])])?.rule).toBe('WebFetch: domain:example.com, Read')
    expect(ruleWords([{ type: 'addDirectories', directories: ['C:/work/a', 'C:/work/b'], destination: 'session' }])).toEqual({ rule: 'Access to C:/work/a, C:/work/b', scope: 'this session only' })
  })

  it('skips what says nothing readable, and answers undefined when nothing is left (negative)', () => {
    expect(ruleWords([])).toBeUndefined()
    expect(ruleWords([null, 3, { type: 'setMode', mode: 'acceptEdits', destination: 'session' }, add([{ toolName: 'Bash', ruleContent: 'x' }], 'session', 'deny'), add([{}, { toolName: 7 }])])).toBeUndefined()
    expect(ruleWords([null, add([{ toolName: 'Bash', ruleContent: 'ok' }], 'nowhere')])).toEqual({ rule: 'ok', scope: 'this session only' })
  })
})
