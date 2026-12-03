import 'server-only';
import { z } from 'zod';
import type { Q } from '../db';
import { MOST_TAGS, readLine, TAG } from './line';
import { localParts } from './time';

// Reading a typed want into fixed fields (openspec conditional-intents, design D5). Two readers behind one type: rules,
// always there, and a model behind INTENT_READER_MODEL=on. The person sees the fields as pills and confirms or fixes
// them before anything is posted. Both readings, and what was confirmed, are kept for the trial.

export type Fields = {
  title: string; tags: string[];
  /** 'YYYY-MM-DD' on the campus's clock, or null when the line names no day. */
  day: string | null;
  /** 'HH:mm' on the campus's clock, or null when the line names no time. */
  time: string | null;
  place: string | null;
  /** What it costs, in cents; 0 for "free"; null when not said. */
  costCents: number | null;
  /** The fewest people the person would go with; null when not said. */
  minPeople: number | null;
  /** The most they would pay, in cents; null when not said. */
  maxCents: number | null;
};
export type Reader = 'model' | 'rules';
/** A model call: the prompt in, the text out. Only `gatewayReader` costs money. */
export type ModelCall = (input: { instructions: string; prompt: string; model: string }) => Promise<string>;

/** On the gateway's list on 2026-12-01 at $0.10 per million tokens read: the same small model as the week's note. */
export const READER_MODEL = 'anthropic/claude-haiku-5.5';
export const readerOn = (env: Record<string, string | undefined> = process.env) => env.INTENT_READER_MODEL === 'on';
const LIMIT_MS = 4000;

const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const COUNT = `(\\d{1,2}|${Object.keys(NUMBERS).join('|')})`;
const MONEY = '\\$\\s?(\\d{1,4}(?:\\.\\d{2})?)';
const cents = (said: string) => Math.round(Number(said) * 100);
const count = (said: string) => NUMBERS[said.toLowerCase()] ?? Number(said);

/** The rules' reading. Pure: the same line, timezone and moment always give the same answer, and nothing is made up. */
export function readByRules(line: string, tz: string, now: Date): Fields {
  let rest = ` ${line.replace(/\s+/g, ' ').trim()} `;
  const take = (pattern: RegExp) => { const found = pattern.exec(rest); if (found) rest = `${rest.slice(0, found.index)} ${rest.slice(found.index + found[0].length)}`; return found; };
  const most = take(new RegExp(`,? (?:for )?(?:under|max|up to|at most|no more than|less than|below|not over) ${MONEY}`, 'i'));
  const maxCents = most ? cents(most[1]) : null;
  const priced = take(new RegExp(`,? (?:it'?s |costs? |for )?${MONEY}(?: each| a head| per person| pp)?(?=[ ,.])`, 'i'));
  const free = priced ? null : take(/,? (?:it'?s )?free(?=[ ,.])/i);
  const costCents = priced ? cents(priced[1]) : free ? 0 : null;
  const fewest = take(new RegExp(`,? (?:if|when|once) (?:at least )?${COUNT} (?:people |of us |others )?(?:come|join|go|are in|can come|can make it|say yes)(?=[ ,.])`, 'i'))
    ?? take(new RegExp(`,? (?:with )?at least ${COUNT}(?: people| of us| others)?(?=[ ,.])`, 'i'))
    ?? take(new RegExp(`,? need ${COUNT}(?: people| of us| more)?(?=[ ,.])`, 'i'))
    ?? take(new RegExp(`,? ${COUNT}\\+ people(?=[ ,.])`, 'i'));
  const n = fewest ? count(fewest[1]) : null, minPeople = n !== null && n >= 2 && n <= 50 ? n : null;
  const read = readLine(rest, tz, now), today = localParts(tz, now).date;
  // A place said without an @: "at Southpoint Park". Capitalised words only, so "at noon" or "at home" are left.
  let title = read.title, place: string | null = null;
  const at = / ?,? (?:at|in) ((?:[A-Z][\w'’.&-]*)(?: (?:[A-Z][\w'’.&-]*|of|the))*)(?=$|[ ,.])/.exec(title);
  if (at) { place = at[1].trim(); title = `${title.slice(0, at.index)}${title.slice(at.index + at[0].length)}`; }
  title = title.replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '').replace(/\s+/g, ' ');
  return {
    title, tags: read.tags,
    day: read.starts ? read.starts.slice(0, 10) : read.day !== today ? read.day : null,
    time: read.starts ? read.starts.slice(11, 16) : null,
    place, costCents, minPeople, maxCents,
  };
}

// Each field is checked on its own: one that fails takes the rules' value.
const FIELD = {
  title: z.string().trim().min(1).max(200),
  tags: z.array(z.string().regex(TAG)).max(MOST_TAGS),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  place: z.string().trim().min(1).max(120).nullable(),
  costCents: z.number().int().min(0).max(1000000).nullable(),
  minPeople: z.number().int().min(2).max(50).nullable(),
  maxCents: z.number().int().min(0).max(1000000).nullable(),
} as const;
type Key = keyof typeof FIELD;

const INSTRUCTIONS = `You read one line a student typed about something they want to do with other people, and return JSON only, with these keys:
title (what it is, without the day, time, place, cost or conditions), tags (the @words in the line, without @, lower case),
day ("YYYY-MM-DD" or null), time ("HH:mm", 24-hour, or null), place (or null), costCents (what it costs in cents, 0 for free, or null),
minPeople (the fewest people the writer would go with, counting themselves, or null), maxCents (the most the writer would pay in cents, or null).
Use null for anything the line does not say. Never guess.`;

/** The model's reading, field by field, with the rules' value wherever the model's fails its check. Null when the call fails or is late. */
export async function readByModel(line: string, tz: string, now: Date, places: readonly string[], call: ModelCall, rules: Fields = readByRules(line, tz, now)): Promise<{ fields: Fields; raw: unknown; fellBack: Key[] } | null> {
  const today = localParts(tz, now);
  // Only the line, today's date and the campus's place names. Nothing about the person.
  const prompt = `Today is ${today.weekday} ${today.date}.\nPlaces here: ${places.slice(0, 60).join(', ') || 'none listed'}.\nLine: ${line}`;
  let text: string;
  try {
    text = await Promise.race([call({ instructions: INSTRUCTIONS, prompt, model: READER_MODEL }), new Promise<never>((_, no) => setTimeout(() => no(new Error('late')), LIMIT_MS))]);
  } catch { return null; }
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const fields = { ...rules }, fellBack: Key[] = [];
  for (const key of Object.keys(FIELD) as Key[]) {
    const got = FIELD[key].safeParse(raw[key] === undefined ? null : raw[key]);
    if (got.success) (fields as Record<Key, unknown>)[key] = got.data; else fellBack.push(key);
  }
  return { fields, raw, fellBack };
}

/**
 * Reads a line for the panel's pills and keeps the reading. The rules always read it; the model too when its switch is
 * on and `call` is given. Returns the reading's id, to be confirmed on Post.
 */
export async function readIntentLine(q: Q, personId: string, line: string, campus: { tz: string; places?: readonly string[] }, now: Date = new Date(), call?: ModelCall): Promise<{ id: string; fields: Fields; reader: Reader }> {
  const text = line.replace(/\s+/g, ' ').trim().slice(0, 500);
  const rules = readByRules(text, campus.tz, now);
  const model = call && readerOn() ? await readByModel(text, campus.tz, now, campus.places ?? [], call, rules) : null;
  const fields = model?.fields ?? rules, reader: Reader = model ? 'model' : 'rules';
  const { rows: [row] } = await q.query<{ id: string }>('insert into campus_intent_reading(person_id,line,read,reader,model,at) values($1,$2,$3,$4,$5,$6) returning id',
    [personId, text || '-', JSON.stringify({ fields, rules, ...model ? { model: model.raw, fellBack: model.fellBack } : {} }), reader, model ? READER_MODEL : null, now.toISOString()]);
  return { id: row.id, fields, reader };
}

/** Whether what was confirmed differs from what was read, in any field. */
export function corrected(read: Fields, confirmed: Fields): boolean {
  return (Object.keys(FIELD) as Key[]).some(key => JSON.stringify(read[key]) !== JSON.stringify(confirmed[key]));
}

/** Readings counted for the trial (design D9): all, corrected and abandoned, by reader and by the want's arm. */
export async function readingCounts(q: Q, campusId: string | null = null): Promise<{ arm: string | null; reader: Reader; readings: number; corrected: number; abandoned: number }[]> {
  const { rows } = await q.query<{ arm: string | null; reader: Reader; read: { fields: Fields }; confirmed: Fields | null }>(
    `select i.arm,r.reader,r.read,r.confirmed from campus_intent_reading r left join campus_intent i on i.id=r.intent_id
     where (i.id is null or i.trial) and ($1::uuid is null or i.campus_id=$1 or i.id is null)`, [campusId]);
  const counts = new Map<string, { arm: string | null; reader: Reader; readings: number; corrected: number; abandoned: number }>();
  for (const row of rows) {
    const key = `${row.arm}/${row.reader}`, held = counts.get(key) ?? { arm: row.arm, reader: row.reader, readings: 0, corrected: 0, abandoned: 0 };
    held.readings++;
    if (!row.confirmed) held.abandoned++; else if (corrected(row.read.fields, row.confirmed)) held.corrected++;
    counts.set(key, held);
  }
  return [...counts.values()];
}
