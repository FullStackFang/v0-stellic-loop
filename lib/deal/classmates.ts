import 'server-only';
import type { Db, Q } from '../db';
import type { Sender } from '../email/resend';
import { appUrl } from '../url';
import { readSigned, signed } from '../campus/intent-mail';
import { dealKey, emailKey, faceOf, log, partyOf, prove, type DeckCard } from '../campus/pact';
import { classLinkMail } from '../campus/pact-mail';
import { aboutDeal, pactMailOn, pactToken } from '../campus/pact-send';
import { DEALS, pledgeCount, schoolEmail } from './pledge';

// A deal's class (openspec deal-people-from-the-class). Each classmate of the deal's cohort is emailed their own link;
// opening it makes the phone them on that deal, and only then does the sheet offer the whole class, in the order of
// their ties, with their closest people first. A typed address never makes a phone a classmate (design D2).

/** The cookie a personal link sets: the signed token itself, never an address. */
export const youCookie = (slug: string) => `loopd_you_${slug.replace(/-/g, '_')}`;
export const youToken = (contactId: string, slug: string) => signed('deal-you:', [contactId, slug]);
export function readYou(token: string | undefined, slug: string): string | null {
  const [contactId, of] = token ? readSigned('deal-you:', token) ?? [] : [];
  return typeof contactId === 'string' && /^[0-9a-f-]{36}$/.test(contactId) && of === slug ? contactId : null;
}

/** The name a classmate is called by: their preferred first name, else the first word of their name. */
export const shownName = (c: { name: string | null; preferred: string | null }) => c.preferred?.trim() || c.name?.trim().split(/\s+/)[0] || null;

export type Classmate = { contactId: string; email: string; name: string };
type Row = { id: string; email: string; name: string | null; preferred: string | null };

/** The classmate a personal link's token stands for on this deal, or null (no cohort, not in it, no usable address or name). */
export async function classmateOf(q: Q, slug: string, token: string | undefined): Promise<Classmate | null> {
  const contactId = readYou(token, slug), cohort = DEALS[slug]?.cohort;
  if (!contactId || !cohort) return null;
  const { rows: [c] } = await q.query<Row>('select id, email, name, preferred from contact where id=$1 and cohort=$2', [contactId, cohort]);
  const email = c && schoolEmail(c.email), name = c && shownName(c);
  return email && name ? { contactId: c.id, email, name } : null;
}

export async function linksReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.deal_personal_link') is not null as ok");
  return row.ok;
}
/** Whether this address belongs to a classmate who was sent their own link to the deal: then typing it is refused. */
export async function hasOwnLink(q: Q, slug: string, email: string): Promise<boolean> {
  if (!await linksReady(q)) return false;
  const { rows } = await q.query('select 1 from deal_personal_link l join contact c on c.id=l.contact_id where l.slug=$1 and c.email=$2', [slug, email]);
  return rows.length > 0;
}
export const OWN_LINK = 'This address has its own link. Check your Cornell email.';

export async function openedLink(q: Q, slug: string, contactId: string, now: Date = new Date()) {
  if (await linksReady(q)) await q.query('update deal_personal_link set opened_at=coalesce(opened_at,$3) where slug=$1 and contact_id=$2', [slug, contactId, now.toISOString()]);
}
/** The classmate's party on the deal, proven: holding the link is the proof, taken at the first press and not at opening. */
export async function classmateParty(db: Db, slug: string, me: Classmate, now: Date = new Date()): Promise<string> {
  const party = await partyOf(db, dealKey(slug), me.email, me.name);
  await prove(db, party.id, now);
  return party.id;
}

/** Every classmate the sender may pick, by directory address, with the name to call them by. */
export async function classmatesOf(q: Q, slug: string): Promise<Map<string, string>> {
  const cohort = DEALS[slug]?.cohort;
  if (!cohort) return new Map();
  const { rows } = await q.query<Row>('select id, email, name, preferred from contact where cohort=$1', [cohort]);
  return new Map(rows.flatMap(r => { const email = schoolEmail(r.email), name = shownName(r); return email && name ? [[email, name] as [string, string]] : []; }));
}
/** The directory addresses behind `c:<contact id>` handles, for this deal's class only. */
export async function classEmails(q: Q, slug: string, handles: string[]): Promise<string[]> {
  const ids = handles.flatMap(h => /^c:([0-9a-f-]{36})$/.exec(h)?.[1] ?? []), cohort = DEALS[slug]?.cohort;
  if (!ids.length || !cohort) return [];
  const { rows } = await q.query<{ email: string }>('select email from contact where id=any($1) and cohort=$2', [ids, cohort]);
  return rows.flatMap(r => schoolEmail(r.email) ?? []);
}

export type ClassCard = DeckCard & { said: 'maybe' | null };
/**
 * The sheet's people for a known classmate (design D3-D5): the class and everyone else on the deal, once each, never
 * them. In order: the people they marked themselves and the organizer's marks touching them, strongest first; then
 * people in, by when they came; then Maybes; then the rest A to Z. Never another person's own answers about them.
 * `first`: their people, at most three, friends or close, who have not answered, opted out or been picked by them.
 */
export async function classDeck(q: Q, slug: string, me: Classmate): Promise<{ deck: ClassCard[]; first: ClassCard[] }> {
  const cohort = DEALS[slug]?.cohort, eventKey = dealKey(slug);
  if (!cohort) return { deck: [], first: [] };
  const { rows: contacts } = await q.query<Row>('select id, email, name, preferred from contact where cohort=$1 and id<>$2', [cohort, me.contactId]);
  const { rows: parties } = await q.query<{ id: string; email: string; name: string | null; proven: boolean; last: string | null }>(
    `select p.id, p.email, p.name, p.proven_at is not null as proven,
            (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1) as last
       from campus_pact_party p where p.event_key=$1 and p.email is not null`, [eventKey]);
  const { rows: pledges } = await q.query<{ email: string }>('select email from deal_pledge where slug=$1 order by created_at, email', [slug]);
  const { rows: ties } = await q.query<{ other: string; level: number }>(
    `select other, max(level)::int as level from (
       select to_id as other, level from contact_tie_mark where source='member' and from_id=$1
       union all select case when from_id=$1 then to_id else from_id end, level from contact_tie_mark where source='organizer' and (from_id=$1 or to_id=$1)
     ) t group by other`, [me.contactId]);
  const { rows: mine } = await q.query<{ email: string }>(
    `select r.email from campus_pact k join campus_pact_party s on s.id=k.sender join campus_pact_party r on r.id=k.recipient
      where s.event_key=$1 and s.email=$2 and k.status in ('pending','accepted') and r.email is not null`, [eventKey, me.email]);
  const inAt = new Map(pledges.map((p, i) => [p.email, i])), party = new Map(parties.map(p => [p.email, p])), level = new Map(ties.map(t => [t.other, t.level]));
  const picked = new Set(mine.map(m => m.email));

  type Card = ClassCard & { email: string; last: string | null; level: number; surname: string | null };
  const cards: Card[] = [];
  for (const c of contacts) {
    const email = schoolEmail(c.email), name = shownName(c);
    if (!email || !name || email === me.email) continue;
    const p = party.get(email);
    cards.push({ id: p?.id ?? `c:${c.id}`, name, face: faceOf(c.id), in: inAt.has(email), said: p?.last === 'maybe' ? 'maybe' : null, email, last: p?.last ?? null,
      level: level.get(c.id) ?? 0, surname: c.name?.trim().split(/\s+/).slice(1).pop() ?? null });
  }
  const known = new Set(cards.map(c => c.email));
  // Everyone else on the deal, as the shared deck shows them: in, or a proven Maybe, with a name.
  for (const p of parties) {
    if (known.has(p.email) || p.email === me.email || !p.name) continue;
    const isIn = inAt.has(p.email), maybe = p.proven && p.last === 'maybe';
    if (isIn || maybe) cards.push({ id: p.id, name: p.name, face: faceOf(p.id), in: isIn, said: maybe ? 'maybe' : null, email: p.email, last: p.last, level: 0, surname: null });
  }
  // Two with the same first name get their last initial.
  const count = new Map<string, number>();
  for (const c of cards) count.set(c.name, (count.get(c.name) ?? 0) + 1);
  for (const c of cards) if (count.get(c.name)! > 1 && c.surname) c.name = `${c.name} ${c.surname[0].toUpperCase()}.`;

  const tier = (c: Card) => c.level ? 0 : c.in ? 1 : c.said ? 2 : 3;
  cards.sort((a, b) => tier(a) - tier(b) || (tier(a) === 0 ? b.level - a.level : 0) || (tier(a) === 1 ? inAt.get(a.email)! - inAt.get(b.email)! : 0) || a.name.localeCompare(b.name));

  const candidates = cards.filter(c => c.level >= 2 && !c.in && !c.last && !picked.has(c.email));
  const { rows: out } = candidates.length ? await q.query<{ key: string }>('select email_key as key from campus_pact_optout where email_key=any($1)', [candidates.map(c => emailKey(c.email))]) : { rows: [] };
  const optedOut = new Set(out.map(o => o.key));
  const plain = (c: Card): ClassCard => ({ id: c.id, name: c.name, face: c.face, in: c.in, said: c.said });
  return { deck: cards.map(plain), first: candidates.filter(c => !optedOut.has(emailKey(c.email))).slice(0, 3).map(plain) };
}

/** "Your people first", as it went: shown, asked, or not now. The suggested person is kept by handle. */
export async function logPrompt(q: Q, slug: string, party: string, what: 'shown' | 'ask' | 'not_now', handle: string, now: Date = new Date()) {
  await log(q, dealKey(slug), `prompt_${what}`, { party, detail: { suggested: handle } }, now);
}

export type LinksSent = { sent: number; before: number; failed: number; skipped: string[]; off?: string };
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
/**
 * "Email the class their links" (design D2): one email to each classmate not sent one before and not opted out, straight
 * through the mail provider. The row is written first, so two presses at once send once; a send that fails is taken back
 * so the next press tries again. Classmates with no Cornell address or no name are listed, not sent.
 */
export async function sendClassLinks(db: Db, slug: string, o: { sender: Sender | null; from?: string; env?: Record<string, string | undefined>; now?: Date; gapMs?: number }): Promise<LinksSent> {
  const deal = DEALS[slug], env = o.env ?? process.env, now = o.now ?? new Date(), result: LinksSent = { sent: 0, before: 0, failed: 0, skipped: [] };
  const from = o.from ?? env.PACT_MAIL_FROM ?? env.INTENT_MAIL_FROM ?? env.WHEN_FROM;
  if (!deal?.cohort) return { ...result, off: 'This deal has no class.' };
  if (!await linksReady(db)) return { ...result, off: 'Run the migration first (deal_personal_link).' };
  if (!pactMailOn(env) || !o.sender || !from) return { ...result, off: 'Sending is off: set PACT_MAIL_SENDING=on and RESEND_API_KEY.' };
  if (!appUrl('/').startsWith('https://')) return { ...result, off: 'Send from the live site, so the links lead somewhere.' };
  const { rows } = await db.query<Row & { sent: boolean }>(
    `select c.id, c.email, c.name, c.preferred, exists(select 1 from deal_personal_link l where l.slug=$2 and l.contact_id=c.id) as sent
       from contact c where c.cohort=$1 order by c.name`, [deal.cohort, slug]);
  const address = from.replace(/^.*<([^>]+)>\s*$/, '$1').trim(), about = aboutDeal(deal, await pledgeCount(db, slug)), eventKey = dealKey(slug);
  for (const c of rows) {
    const email = schoolEmail(c.email), name = shownName(c);
    if (c.sent) { result.before++; continue; }
    if (!email || !name) { result.skipped.push(`${c.name ?? c.email} (${!email ? 'not a cornell.edu address' : 'no name'})`); continue; }
    const { rows: [out] } = await db.query<{ out: boolean }>('select exists(select 1 from campus_pact_optout where email_key=$1) as out', [emailKey(email)]);
    if (out.out) continue;
    const { rows: claimed } = await db.query('insert into deal_personal_link(slug,contact_id,sent_at) values($1,$2,$3) on conflict do nothing returning 1', [slug, c.id, now.toISOString()]);
    if (!claimed.length) { result.before++; continue; }
    const party = await partyOf(db, eventKey, email, name);
    const stop = appUrl(`/api/if-link/${pactToken('stop', party.id, eventKey)}`);
    const mail = classLinkMail(name, about, { open: appUrl(`/deal/${slug}/you/${youToken(c.id, slug)}`), page: appUrl(`/deal/${slug}`), stop, privacy: appUrl('/privacy') });
    const sent = await o.sender({ id: `deal-you-${slug}-${c.id}`, from: `"Loopd" <${address}>`, to: email, subject: mail.subject, text: mail.text, html: mail.html, unsubscribeUrl: stop }).catch(() => ({ ok: false as const, retry: true }));
    if (sent.ok) result.sent++;
    else { result.failed++; await db.query('delete from deal_personal_link where slug=$1 and contact_id=$2', [slug, c.id]); }
    // The provider takes a couple of emails a second.
    await pause(o.gapMs ?? 600);
  }
  return result;
}
