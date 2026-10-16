import type { NotebookClient } from '../state/types'

/**
 * Stand-in for the notebook assistant. The real one is `claude -p --resume <session>` in the notebook's
 * folder (its CLAUDE.md holds the instructions) with `--json-schema {reply, add: [{client, text}]}`;
 * tested 2026-10-15: it asked for the missing client, then filed both notes with grammar fixed.
 */
export interface AgentTurn {
  reply: string
  add: { clientId: string; text: string; raw: string }[]
  /** Things still waiting for a client. */
  pending: string[]
}

const TYPOS: Record<string, string> = {
  finaly: 'finally', recieve: 'receive', recieved: 'received', teh: 'the', wich: 'which', untill: 'until', alot: 'a lot',
  becuase: 'because', definately: 'definitely', tommorow: 'tomorrow', dont: "don't", cant: "can't", wont: "won't", im: "I'm",
  i: 'I', thier: 'their', seperate: 'separate', occured: 'occurred', sso: 'SSO', api: 'API', ui: 'UI', qa: 'QA', okta: 'Okta',
  q1: 'Q1', q2: 'Q2', q3: 'Q3', q4: 'Q4', nov: 'November', dec: 'December', oct: 'October', jan: 'January', pr: 'PR', crm: 'CRM',
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

export function findClient(text: string, clients: NotebookClient[]): NotebookClient | undefined {
  const w = new Set(words(text))
  const lower = text.toLowerCase()
  return (
    clients.find((c) => lower.includes(c.name.toLowerCase())) ??
    clients.find((c) => words(c.name).some((p) => p.length >= 3 && w.has(p)))
  )
}

/** Light clean-up: typos, acronyms, drop the client name at the start, sentence case, final period. */
export function tidy(text: string, client?: NotebookClient): string {
  let t = text.trim().replace(/\s+/g, ' ').replace(/^(also|and|plus|oh and)\s+/i, '')
  if (client) {
    for (const name of [client.name, ...words(client.name).filter((p) => p.length >= 3)]) {
      const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(:|-|,)?\\s*`, 'i')
      if (re.test(t)) {
        t = t.replace(re, '')
        break
      }
    }
  }
  t = t.replace(/\b[a-z0-9']+\b/gi, (w) => TYPOS[w.toLowerCase()] ?? w)
  t = t.replace(/\bthere (legal|team|side|end|contract|approval)\b/gi, 'their $1')
  if (!t) return t
  t = t[0].toUpperCase() + t.slice(1)
  return /[.!?]$/.test(t) ? t : t + '.'
}

/** Split a message into separate facts. */
export function splitFacts(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+|;\s*|,?\s+(?:and )?also\s+/i)
    .map((s) => s.trim().replace(/[.,;]+$/, ''))
    .filter((s) => s.length > 2)
}

const list = (clients: NotebookClient[]) => {
  const names = clients.map((c) => c.name)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0] ?? 'a client'
}

export function agentTurn(message: string, clients: NotebookClient[], pending: string[] = []): AgentTurn {
  const active = clients.filter((c) => !c.archived)
  const add: AgentTurn['add'] = []

  // Answering a question about which client.
  if (pending.length) {
    const c = findClient(message, active)
    if (c) {
      for (const raw of pending) add.push({ clientId: c.id, text: tidy(raw), raw })
      const rest = message.replace(new RegExp(`.*?\\b${words(c.name)[0]}\\w*\\b[.,]?`, 'i'), '').trim()
      const more = rest.length > 12 ? agentTurn(rest, clients) : null
      return {
        reply: `Filed under ${c.name}.${more ? ' ' + more.reply : ''}`,
        add: [...add, ...(more?.add ?? [])],
        pending: more?.pending ?? [],
      }
    }
  }

  const facts = splitFacts(message)
  const unclear: string[] = [...pending]
  for (const raw of facts) {
    const c = findClient(raw, active)
    if (c) add.push({ clientId: c.id, text: tidy(raw, c), raw })
    else unclear.push(raw)
  }

  const filed = add.length
    ? `Filed ${add.length === 1 ? 'one note' : `${add.length} notes`} under ${[...new Set(add.map((a) => active.find((c) => c.id === a.clientId)!.name))].join(' and ')}.`
    : ''
  if (unclear.length === 0) return { reply: filed || 'Nothing to file there. Tell me what happened and with which client.', add, pending: [] }
  const what = unclear.length === 1 ? `“${tidy(unclear[0])}”` : `these ${unclear.length} notes`
  return { reply: `${filed ? filed + ' ' : ''}Which client is ${what} for: ${list(active)}?`, add, pending: unclear }
}
