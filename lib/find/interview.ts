import type { Day, Tonight } from './tonight';

// The questions in front of the wall (openspec loopd-find, spec find-search), as plain functions the page runs in the
// browser: what each answer leaves, and which three come out. Words are matched by rule, with no model.

export type Spot = [lat: number, lon: number];
/** An event as the wall holds it. `when`: all its times. `early`: the first is before five. `evening`: only its evening times, null when it has none. */
export type Item = Omit<Tonight, 'at' | 'label'> & { id: string; day: Day; when: string; early: boolean; evening: string | null };
export type NightIn = { title: string; mood: string; steps: string[]; back: string; art: string };
export type Plan = 'date' | 'me';
export type Mood = 'music' | 'stage' | 'laugh' | 'look' | 'film' | 'people';
/** `label`: what the answer's pill says. */
export type Answers = { plan?: { v: Plan | null; label: string }; where?: { at: Spot | null; label: string }; mood?: { v: Mood | null; words: string; label: string }; day?: { v: Day; label: string } };

const MOODS: [Mood, RegExp, RegExp][] = [
  ['music', /jazz|gospel|carol|concert|piano|music/i, /music|jazz|concert|band|gig|sing|carol|gospel|piano/i], ['stage', /musical|play|show|magic/i, /show|theat|broadway|musical|play|magic|danc/i],
  ['laugh', /comedy/i, /comed|laugh|funny|stand.?up|improv/i], ['film', /cinema|film/i, /film|movie|cinema/i], ['look', /museum|gallery|garden/i, /museum|galler|\barts?\b|garden|light/i]];
/** Where someone on their own can talk to the others there. */
const MEET = /\bmeet|people|friends|social/i, WORK = /network|founder|fintech|startup|hiring|career|investor/i;
const moodsOf = (item: Item): Mood[] => [...MOODS.filter(([, kind]) => kind.test(item.kind)).map(([mood]) => mood), ...(lively(item) ? ['people' as const] : [])];
const lively = (item: Item) => item.kind === 'Event' || /\bjam\b|party|social|class|meetup/i.test(item.title);
/** A date is an evening out and not a work event. On your own, everything is open to you. */
const SUITS: Record<Plan, (item: Item) => boolean> = { date: item => item.evening !== null && !(item.kind === 'Event' && WORK.test(item.title)), me: () => true };
const PLANS: [Plan, RegExp][] = [['date', /\bdate|wife|husband|partner|anniversar|girlfriend|boyfriend|romantic/i], ['me', /alone|myself|solo|just me|on my own|travel|trip|visiting|in town/i]];
export const planOf = (words: string): Plan | null => PLANS.find(([, said]) => said.test(words))?.[0] ?? null;
export const moodOf = (words: string): Mood | null => MOODS.find(([, , said]) => said.test(words))?.[0] ?? (MEET.test(words) ? 'people' : null);

const SMALL = new Set(['the', 'and', 'for', 'with', 'that', 'some', 'something', 'want', 'like', 'free', 'tonight', 'tomorrow', 'new', 'york', 'out', 'see', 'not', 'too']);
const named = (words: string, item: Item) => (words.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(word => !SMALL.has(word)).some(word => `${item.title} ${item.place} ${item.kind}`.toLowerCase().includes(word));
/** Whether an event is what someone feels like: their own words against its name and place first, then the mood they point to. */
const feels = (items: Item[], { v, words }: NonNullable<Answers['mood']>) => {
  const said = words ? items.filter(item => named(words, item)) : [];
  if (said.length) return said;
  return v ? items.filter(item => moodsOf(item).includes(v)) : /\bfree\b/i.test(words) ? items.filter(item => item.price === 'Free') : [];
};

/** Miles on foot, near enough: the straight line and a quarter more for the streets. Null when either end is not known. */
export function milesTo(from: Spot | null | undefined, item: { spot: Spot | null }): number | null {
  return from && item.spot ? Math.hypot((item.spot[1] - from[1]) * 52.4, (item.spot[0] - from[0]) * 69) * 1.25 : null;
}
export const farLabel = (miles: number | null) => miles === null ? null : miles <= 1.5 ? `${Math.max(1, Math.round(miles * 20))} min walk` : `${miles.toFixed(1)} miles away`;
/** The nearest circle that still leaves a choice: 2 miles, then 5, then everywhere. */
const near = (items: Item[], from: Spot | null) => {
  for (const most of from ? [2, 5] : []) { const close = items.filter(item => (milesTo(from, item) ?? Infinity) <= most); if (close.length >= 3) return close; }
  return items;
};

/** What the answers so far leave on the wall. */
export function left(items: Item[], a: Answers): Item[] {
  let rest = items;
  if (a.plan?.v) rest = rest.filter(SUITS[a.plan.v]);
  if (a.day) rest = rest.filter(item => item.day === a.day!.v);
  if (a.mood) rest = feels(rest, a.mood);
  return near(rest, a.where?.at ?? null);
}

/** The next three, of different kinds and places while there is a choice. A date gets two places to go and one night in. */
export function picks(items: Item[], nights: NightIn[], a: Answers, round: number): { out: Item[]; night: NightIn | null; more: boolean } {
  const size = a.plan?.v === 'date' ? 2 : 3, days: Day[] = ['tonight', 'tomorrow'], rest = left(items, a), all = days.flatMap(day => spread(rest.filter(item => item.day === day)));
  const rounds = Math.max(1, Math.ceil(all.length / size)), from = (round % rounds) * size;
  const suited = [...nights].sort((x, y) => Number(y.mood === a.mood?.v) - Number(x.mood === a.mood?.v));
  return { out: all.slice(from, from + size), night: size === 2 ? suited[round % suited.length] ?? null : null, more: rounds > 1 };
}
/** An order for showing three at a time: every one with a picture before any without, and within each three no kind or place twice while there is a choice. */
export function spread<T extends { kind: string; place: string; picture: string | null }>(items: T[], size = 3): T[] {
  const pictured = items.filter(item => item.picture), plain = items.filter(item => !item.picture), out: T[] = [];
  while (pictured.length || plain.length) {
    const rest = pictured.length ? pictured : plain;
    const shown = out.slice(out.length - out.length % size), kinds = shown.map(item => item.kind), places = shown.map(item => item.place);
    const kind = rest.findIndex(item => !kinds.includes(item.kind)), place = rest.findIndex(item => !places.includes(item.place));
    out.push(...rest.splice(Math.max(0, kind >= 0 ? kind : place), 1));
  }
  return out;
}
