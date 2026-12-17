// What Mohar calls you. Separate from `name`: your full name also spots transfers
// to yourself (findTransfers.ts), so a nickname must never replace it. Pure, so tests run it directly.

/** Set by the name step; empty falls back to your first name. */
export type CallNameSettings = { name: string; callName: string };

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Ways to be called, best first: your first name, with "ji" in Nepal, and a playful one. */
export function callIdeas(typed: string, nepal: boolean, playful: string): string[] {
  const first = clean(typed).split(' ')[0];
  const ideas = first ? [first, ...(nepal ? [`${first} ji`] : []), playful] : [playful];
  return [...new Set(ideas)];
}

/** How copy addresses you; '' when Mohar doesn't know. */
export function callNameOf(s: CallNameSettings): string {
  return clean(s.callName) || clean(s.name).split(' ')[0];
}
