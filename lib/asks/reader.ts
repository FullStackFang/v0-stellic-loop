// Reading "I'm in if…" (openspec tool-members, design D2). The member types a line; it is read into conditions,
// shown back as chips the member can change, and counts only once they confirm. Rules always; a model behind
// ASK_READER_MODEL=on, the same gateway pattern as the week note and the intent reader. Whatever the model says is
// checked against the condition shape and the group's own members, and the rules stand when it fails.

import { conditionsSchema, type Conditions } from './settle';

export type Member = { id: string; name: string };
export type ModelCall = (input: { instructions: string; prompt: string; model: string }) => Promise<string>;
export const ASK_READER_MODEL = 'anthropic/claude-haiku-5.5';
export const askReaderOn = (env: Record<string, string | undefined> = process.env) => env.ASK_READER_MODEL === 'on';
export const LINE_MAX = 400;

const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const count = (word: string) => /^\d+$/.test(word) ? Number(word) : WORDS[word.toLowerCase()];
const NUM = '(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';

/** Reads a line by rules alone: fewest people, most cost, a member named, most people. What is left over is kept as other. */
export function readByRules(line: string, members: readonly Member[]): Conditions {
  const text = line.trim().slice(0, LINE_MAX), out: Conditions = {};
  let rest = text;
  const take = (pattern: RegExp, use: (match: RegExpMatchArray) => boolean) => {
    const match = rest.match(pattern);
    if (match && use(match)) rest = rest.replace(match[0], ' ');
  };
  take(new RegExp(`(?:at least|min(?:imum)?|if|once|when)\\s+${NUM}\\s*(?:\\+|or more)?\\s*(?:people|of us|others|come|are in|go|going|show)?`, 'i'), m => {
    const n = count(m[1]); if (!n || n < 2 || n > 50) return false; out.min_people = n; return true;
  });
  take(new RegExp(`${NUM}\\s*(?:\\+|or more)\\s*(?:people)?`, 'i'), m => {
    if (out.min_people) return false; const n = count(m[1]); if (!n || n < 2 || n > 50) return false; out.min_people = n; return true;
  });
  take(/(?:under|below|less than|at most|max(?:imum)?|no more than|up to|<)\s*\$\s?(\d{1,5}(?:\.\d{1,2})?)/i, m => { out.max_cost = Number(m[1]); return true; });
  take(/\$\s?(\d{1,5}(?:\.\d{1,2})?)\s*(?:or less|max|tops)/i, m => { if (out.max_cost !== undefined) return false; out.max_cost = Number(m[1]); return true; });
  take(new RegExp(`(?:no more than|at most|max(?:imum)?|under)\\s+${NUM}\\s*(?:people)?`, 'i'), m => { const n = count(m[1]); if (!n) return false; out.max_people = n; return true; });
  // A member named: by their whole name or first name, each once. Only members of the same group (design, open question).
  const lower = rest.toLowerCase();
  const word = (name: string) => name.length > 1 && new RegExp(`\\b${name.replace(/[^a-z' -]/g, '')}\\b`).test(lower);
  const named = members.find(member => word(member.name.toLowerCase())) ?? members.find(member => {
    const first = member.name.split(/\s+/)[0]?.toLowerCase();
    return first && first.length > 1 && new RegExp(`\\b${first.replace(/[^a-z]/g, '')}\\b`).test(lower) && members.filter(other => other.name.split(/\s+/)[0]?.toLowerCase() === first).length === 1;
  });
  if (named) {
    const not = new RegExp(`(?:not if|not with|unless|without)\\s+${named.name.split(/\s+/)[0]}`, 'i').test(rest);
    if (not) out.not_with = named.id; else out.with_person = named.id;
    rest = rest.replace(new RegExp(`(?:not if|not with|unless|without|if|when|once)?\\s*${named.name.split(/\s+/)[0]}(?:\\s+\\S+)?\\s*(?:is|'s|comes|goes|is going|is in|going|comes too)?`, 'i'), ' ');
  }
  // What is left, once the joining words are gone, is a condition Loopd does not solve.
  const left = rest.replace(/\b(i'?m|im|in|if|and|it'?s|it is|its|the|a|come|comes|people|of us|go|going|count me|me|only|as long as|provided|but)\b/gi, ' ').replace(/[,.;:!&+]/g, ' ').replace(/\s+/g, ' ').trim();
  if (left.length > 2) out.other = text.slice(0, 200);
  return conditionsSchema.parse(out);
}

export const READER_INSTRUCTIONS = `You read one line a group member wrote about when they will join a session. Return only JSON with any of these keys:
min_people (int, the fewest people going including them), max_cost (number, dollars), with_person (the exact name of one listed member who must go),
max_people (int), not_with (the exact name of one listed member who must not go), other (a short phrase for anything else).
Leave a key out when the line does not say it. Use only names from the list.`;

/** Turns a model's JSON into conditions, with names mapped to the group's members. Null when it is not usable. */
export function cleanReading(raw: string, members: readonly Member[]): Conditions | null {
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let value: Record<string, unknown>;
  try { value = JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const byName = (name: unknown) => typeof name === 'string' ? members.find(member => member.name.toLowerCase() === name.trim().toLowerCase())?.id : undefined;
  const shaped = { ...value, with_person: byName(value.with_person), not_with: byName(value.not_with) };
  const parsed = conditionsSchema.safeParse(shaped);
  return parsed.success ? parsed.data : null;
}

/** Reads a member's line: the model when it is switched on and answers sensibly, the rules otherwise. Never throws. */
export async function readConditions(line: string, members: readonly Member[], call?: ModelCall): Promise<{ conditions: Conditions; reader: 'model' | 'rules' }> {
  const text = line.trim().slice(0, LINE_MAX);
  if (call && askReaderOn() && text) {
    try {
      const prompt = JSON.stringify({ line: text, members: members.map(member => member.name) });
      const reading = cleanReading(await call({ instructions: READER_INSTRUCTIONS, prompt, model: ASK_READER_MODEL }), members);
      if (reading) return { conditions: reading, reader: 'model' };
    } catch { /* the rules stand */ }
  }
  return { conditions: readByRules(text, members), reader: 'rules' };
}

/** Each change the member made to the reading, key by key, for the record (design D2). */
export function corrections(read: Conditions, confirmed: Conditions, at: string): { at: string; key: string; from: unknown; to: unknown }[] {
  const keys = new Set([...Object.keys(read), ...Object.keys(confirmed)]) as Set<keyof Conditions>;
  return [...keys].filter(key => JSON.stringify(read[key]) !== JSON.stringify(confirmed[key])).map(key => ({ at, key, from: read[key] ?? null, to: confirmed[key] ?? null }));
}
