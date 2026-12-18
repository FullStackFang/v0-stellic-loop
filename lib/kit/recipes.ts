import type { Layout, Lines, SizeKey, State } from './kit';

// Recipes (openspec tool-nat, design D3, D4): which posts a campaign has and when each goes out are fixed here per
// kind of campaign. Dates are counted back from the event's day. Facts (day, time, place, link, names) are put on the
// cards and in the captions by this code; the free words start as plain ones a person edits. No model decides either.

export type Kind = 'speaker' | 'event' | 'nodate';
export const KINDS: Record<Kind, string> = { speaker: 'Speaker event', event: 'Event', nodate: 'Something without a date' };

/** What the code knows about the event. `day` is its local day 'YYYY-MM-DD' and `time` its local start "7:00 PM". */
export type Facts = { group: string; title: string; day: string | null; time: string | null; zone: string | null; place: string | null; link: string | null; speaker: string | null; feedback: string | null };

type Step = { key: string; title: string; layout: Layout; /** Days before the event's day (negative: after). */ daysBefore?: number; time?: 'morning' | 'hourBefore' | 'start'; optional?: true; asset?: true; sizes?: SizeKey[]; only?: Kind[] };
const SQUARE: SizeKey[] = ['1080x1080'], ANCHOR: SizeKey[] = ['1080x1080', '1920x1080', '2160x1080', '1200x630'], ROOM: SizeKey[] = ['1080x1080', '1920x1080'];
const DATED: Step[] = [
  { key: 'savedate', title: 'Save the date', layout: 'savedate', daysBefore: 21 },
  { key: 'announce', title: 'Announcement', layout: 'event', daysBefore: 14, sizes: ANCHOR },
  { key: 'who', title: 'Who it is for', layout: 'statement', daysBefore: 10, only: ['speaker'] },
  { key: 'd7', title: '7 days', layout: 'series', daysBefore: 7 },
  { key: 'question', title: 'A question', layout: 'series', daysBefore: 5, only: ['speaker'] },
  { key: 'd3', title: '3 days', layout: 'series', daysBefore: 3 },
  { key: 'tonight', title: 'Tonight', layout: 'series', daysBefore: 0, time: 'morning' },
  { key: 'hour', title: '1 hour', layout: 'series', daysBefore: 0, time: 'hourBefore', optional: true, only: ['speaker'] },
  { key: 'live', title: "We're live", layout: 'series', daysBefore: 0, time: 'start', only: ['speaker'] },
  { key: 'soldout', title: 'Sold out', layout: 'series', daysBefore: 2, optional: true },
  { key: 'thanks', title: 'Thank you', layout: 'message', daysBefore: -1, optional: true },
  { key: 'holding', title: 'Holding slide', layout: 'message', asset: true, sizes: ROOM, only: ['speaker'] },
  { key: 'feedback', title: 'Feedback QR', layout: 'message', asset: true, sizes: ROOM, only: ['speaker'] },
];
const UNDATED: Step[] = [
  { key: 'what', title: 'What it is', layout: 'statement' },
  { key: 'whofor', title: 'Who it is for', layout: 'statement' },
  { key: 'how', title: 'How to join', layout: 'statement' },
];

const addDays = (day: string, days: number) => { const at = new Date(`${day}T12:00:00Z`); at.setUTCDate(at.getUTCDate() + days); return at.toISOString().slice(0, 10); };
const parts = (day: string) => new Date(`${day}T12:00:00Z`);
const fmt = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(parts(day));
/** "7:00 PM" an hour earlier is "6:00 PM". */
export function hourBefore(time: string): string {
  const match = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(time);
  if (!match) return time;
  const hour24 = (Number(match[1]) % 12) + (match[3] === 'PM' ? 12 : 0), earlier = (hour24 + 23) % 24;
  return `${earlier % 12 || 12}:${match[2]} ${earlier < 12 ? 'AM' : 'PM'}`;
}

export type Draft = { key: string; title: string; layout: Layout; postDay: string | null; postTime: string | null; optional: boolean; sizes: SizeKey[]; channels: string[]; lines: Lines; captions: Record<string, string>; state: State; needs: string[] };

/** The posts a campaign of this kind gets, in posting order with cards for the room last, each with its facts filled in. */
export function recipe(kind: Kind, facts: Facts): Draft[] {
  const steps = kind === 'nodate' || !facts.day ? UNDATED : DATED.filter(step => !step.only || step.only.includes(kind));
  const dated = steps.map(step => {
    const postDay = step.asset || step.daysBefore === undefined || !facts.day ? null : addDays(facts.day, -step.daysBefore);
    const postTime = postDay === null || !step.time ? null : step.time === 'morning' ? '9:00 AM' : !facts.time ? null : step.time === 'start' ? facts.time : hourBefore(facts.time);
    const { lines, captions, needs } = fill(step.key, kind, facts);
    return { key: step.key, title: step.title, layout: step.layout, postDay, postTime, optional: step.optional === true, sizes: step.sizes ?? SQUARE,
      channels: step.asset ? [] : ['LinkedIn', 'WhatsApp'], lines, captions: step.asset ? {} : captions, state: (step.asset ? 'asset' : 'draft') as State, needs };
  });
  const minutes = (time: string | null) => { const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(time ?? ''); return m ? ((Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0)) * 60 + Number(m[2]) : 0; };
  return dated.map((post, index) => ({ post, index })).sort((a, b) => (a.post.postDay === null ? 1 : 0) - (b.post.postDay === null ? 1 : 0)
    || (a.post.postDay ?? '').localeCompare(b.post.postDay ?? '') || minutes(a.post.postTime) - minutes(b.post.postTime) || a.index - b.index).map(each => each.post);
}

/** The lines and captions of one post: facts from the event, plain words for the rest. A fact the event lacks is named in `needs`. */
export function fill(key: string, kind: Kind, facts: Facts): { lines: Lines; captions: Record<string, string>; needs: string[] } {
  const needs: string[] = [];
  const link = facts.link ?? (needs.push('the event link'), 'Needs the event link');
  const day = facts.day, long = day ? fmt(day, { weekday: 'long', month: 'long', day: 'numeric' }) : '', short = day ? fmt(day, { month: 'short', day: 'numeric' }) : '';
  const zone = facts.zone ? ` ${facts.zone}` : '', at = facts.time ? `${facts.time}${zone}` : '';
  const when = [long, at].filter(Boolean).join(' · '), where = facts.place ?? 'Online';
  const series = kind === 'speaker' ? 'Speaker Event Series' : facts.group, upper = facts.title.toUpperCase();
  const withSpeaker = facts.speaker ? `A conversation with ${facts.speaker}.` : `${facts.title}, with ${facts.group}.`;
  const date = [short, at].filter(Boolean).join(' · ');
  const foot = facts.link ? 'Get a ticket: link in bio' : 'Ticket link to come';
  const cap = (hook: string, body = '') => ({
    LinkedIn: [hook, `${facts.link ? 'Register' : 'Link'}: ${link}`, body || `${facts.speaker ? `${facts.speaker} joins` : 'Join'} ${facts.group}${long ? ` on ${long}` : ''}${at ? ` at ${at}` : ''}. ${where}.`].join('\n\n'),
    WhatsApp: [hook, [short, at, where].filter(Boolean).join(' · '), link].filter(Boolean).join('\n'),
  });
  const count = (n: number) => ({ lines: { pill: series, date, num: String(n), big: n === 1 ? 'DAY TO GO' : 'DAYS TO GO', sub: '', foot }, captions: cap(`${n} days to go: ${facts.title}`) });
  const made: Record<string, () => { lines: Lines; captions: Record<string, string> }> = {
    savedate: () => ({ lines: { eyebrow: 'Save the date', weekday: day ? fmt(day, { weekday: 'long' }) : '', bigDate: short, title: upper, detail: [at, where].filter(Boolean).join(' · '), seats: '' }, captions: cap(`Save the date: ${facts.title}`) }),
    announce: () => ({ lines: { eyebrow: series, title: upper, lede: withSpeaker, note: '', when }, captions: cap(facts.title, withSpeaker) }),
    who: () => ({ lines: { eyebrow: series, title: 'WHO IT IS FOR', body: 'Curious: You want to know what the work is really like.|Deciding: You are weighing a move and want it straight.', foot: date }, captions: cap(`Who ${facts.title} is for`) }),
    d7: () => count(7), d3: () => count(3),
    question: () => ({ lines: { pill: series, date, num: '', big: 'WHAT WOULD|YOU ASK?', sub: 'Bring your question.', foot }, captions: cap(`What would you ask${facts.speaker ? ` ${facts.speaker}` : ''}?`) }),
    tonight: () => ({ lines: { pill: series, date, num: '', big: '*TONIGHT.*', sub: at ? `${at} · be there` : 'Be there', foot }, captions: cap(`Tonight: ${facts.title}`) }),
    hour: () => ({ lines: { pill: series, date, num: '1', big: 'HOUR TO GO', sub: '', foot }, captions: cap(`One hour to go: ${facts.title}`) }),
    live: () => ({ lines: { pill: 'Live now', date, num: '', big: "*WE'RE*|*ON AIR.*", sub: 'Join from the link in bio', foot }, captions: cap(`We are live: ${facts.title}`) }),
    soldout: () => ({ lines: { pill: series, date, num: '', big: '*SOLD OUT.*', sub: 'More tickets added', foot }, captions: cap(`${facts.title} sold out. More tickets are open.`) }),
    thanks: () => ({ lines: { eyebrow: '', headline: 'THANK YOU', hero: '', unit: '', sub: '', body: facts.speaker ? `Thank you to ${facts.speaker} and to everyone who came.` : 'Thank you to everyone who came.', question: '', qr: '', rule: '', lockup: '1' },
      captions: cap(`Thank you${facts.speaker ? `, ${facts.speaker}` : ''}`, `Thank you to everyone who joined ${facts.group} for ${facts.title}.`) }),
    holding: () => ({ lines: { eyebrow: 'Starting in', headline: '', hero: '30', unit: 'minutes', sub: '', body: '', question: '', qr: '', rule: '', lockup: '' }, captions: {} }),
    feedback: () => ({ lines: { eyebrow: '', headline: 'HOW DID|WE DO?', hero: '', unit: '', sub: '', body: '', question: 'Two minutes. Scan and tell us.', qr: facts.feedback ?? facts.link ?? '', rule: '1', lockup: '1' }, captions: {} }),
    what: () => ({ lines: { eyebrow: facts.group, title: upper, body: 'What: Say what it is in one line.|Why: Say why it matters now.', foot: 'Link in bio' }, captions: cap(facts.title) }),
    whofor: () => ({ lines: { eyebrow: facts.group, title: 'WHO IT IS FOR', body: 'You: Say who should read this.|Not sure: Say who to ask.', foot: 'Link in bio' }, captions: cap(`Who ${facts.title} is for`) }),
    how: () => ({ lines: { eyebrow: facts.group, title: 'HOW TO JOIN', body: 'First: Say the first step.|By: Say the date it closes.', foot: 'Link in bio' }, captions: cap(`How to join: ${facts.title}`) }),
  };
  // A card for the room carries no ticket link, so it needs none.
  if (key === 'holding' || key === 'thanks') needs.length = 0;
  if (key === 'feedback') { needs.length = 0; if (!facts.feedback && !facts.link) needs.push('a link for the QR code'); }
  return { ...(made[key] ?? made.what)(), needs };
}
