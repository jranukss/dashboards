import type { ChatMessage, Task } from '../state/types'

/**
 * Stand-in for Claude in task conversations. The real app sends the message to
 * `claude -p --session-id/--resume` and shows its answer; this only fakes a plausible reply.
 */
export function simulateReply(task: Task, messages: ChatMessage[]): string {
  const turn = messages.filter((m) => m.role === 'claude').length
  const last = messages[messages.length - 1]?.text ?? ''
  const t = task.title.toLowerCase()

  if (turn === 0) {
    if (/understand|explain|teach|learn|onboard/.test(t)) {
      return [
        `Happy to help with “${task.title}”. A plan that usually works:`,
        '',
        '1. Start with the one-sentence version: what it is and the problem it solves.',
        '2. Show the smallest working example, run it live, and change one thing.',
        '3. Walk through the moving parts in the order they matter, not the order of the docs.',
        '4. End with a small exercise they do on their own, then review it together.',
        '',
        'What do they already know, and how much time do you have? I can turn this into a 30-minute session outline.',
      ].join('\n')
    }
    if (/feedback|review|talk to|1:1|one on one/.test(t)) {
      return [
        `For “${task.title}”, a simple structure:`,
        '',
        '- **What you saw**: one or two specific examples, with links.',
        '- **Why it matters**: what breaks for the team when it happens.',
        '- **What good looks like**: the minimum you expect from now on.',
        '- **Ask, don’t tell**: “What gets in the way of doing this?”',
        '',
        'Want me to draft the message? Paste one or two examples and tell me whether it’s a chat message or a 1:1.',
      ].join('\n')
    }
    return [
      `Let’s work through “${task.title}”.`,
      '',
      'To start: what does “done” look like for you, and is there a deadline or a person waiting on it? With that I can break it into steps, or draft whatever you need to send.',
    ].join('\n')
  }

  const short = last.length > 80 ? last.slice(0, 80).trimEnd() + '…' : last
  const replies = [
    `Got it: “${short}”. Here is how I would adjust it:\n\n- Keep the first step small so there is an early win.\n- Put the part that depends on someone else first, so it is not blocking you later.\n\nWant me to write that up as a checklist in the task details?`,
    `That helps. Based on that, I would drop the third step and spend the time on a concrete example instead. Shall I draft the example?`,
    `Makes sense. A short draft you can edit:\n\n> Hi! Quick follow-up on this. Can we take 20 minutes this week to go through it together? I'll bring an example.\n\nWant it more formal or more casual?`,
  ]
  return replies[(turn - 1) % replies.length]
}

/** Opening message suggested when you start a conversation about a task. */
export function openingPrompt(task: Task): string {
  return `Help me with this: ${task.title}${task.description ? `\n\n${task.description}` : ''}`
}
