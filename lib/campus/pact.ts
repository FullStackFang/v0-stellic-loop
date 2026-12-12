import 'server-only';
import { createHmac } from 'node:crypto';
import type { Db, Q } from '../db';
import { DEALS, pledge, type Deal } from '../deal/pledge';
import { sessionSecret } from '../session';
import { CampusError } from './errors';
import type { PactFrom } from './pact-mail';

// "I'd go with…" (openspec im-in-if; design D0b, D0c and D3-D5 as trimmed by "Read this first"). A person says Maybe on a
// deal and picks up to three people who already said I'm in or Maybe there; the first of them in makes it on for both.
// Phase 1 is the deal page, where every party is a typed Cornell email. Nothing here sends: rows queue in
// campus_pact_mail and lib/campus/pact-send.ts sends them. In code the feature is "pact"; on screen, Maybe.

export const MOST = 3;
const HOUR = 3_600_000;

// ---- Pure rules ----

/**
 * A person on one event, as matching sees them. `said`: a proven Maybe with live picks, or a yes from a link. `min`: the
 * Go with number they hold on the event from the side panel (phase 2), when they hold one.
 */
export type MatchParty = { id: string; going: boolean; said: boolean; names: string[]; min?: number | null };

/**
 * Who is confirmed (design D5 with D0b's "any one of them"). Start with everyone going or who said yes or Maybe; remove
 * anyone who added people none of whom is in the set, or whose number is more than would go; repeat until nobody is
 * removed. Going people are never removed. `others`: people going who are no party here (they count toward a number).
 */
export function confirmed(parties: MatchParty[], others = 0): Set<string> {
  const set = new Set(parties.filter(p => p.going || p.said).map(p => p.id));
  for (let removed = true; removed;) {
    removed = false;
    for (const p of parties) {
      if (!set.has(p.id) || p.going) continue;
      const people = !p.names.length || p.names.some(n => set.has(n)), count = !p.min || set.size + others >= p.min;
      if (people && count) continue;
      set.delete(p.id);
      removed = true;
    }
  }
  return set;
}

const pairKey = (a: string, b: string) => [a, b].sort().join('|');
/**
 * Who an invitation may name (design D0c): a sender is named to the reader only when the two are marked close, and only
 * when they gave a name; everyone else is counted. `forced`: an invitation from someone in, made from their personal
 * link (deal-people-from-the-class D7), names them to anyone. `named` keeps which senders were named, for the record.
 */
export function pactFromFor(senders: { id: string; email: string | null; name: string | null; forced?: boolean }[], reader: string, closePairs: Set<string>): PactFrom & { named: string[] } {
  const named = senders.filter(s => s.name && (s.forced || (s.email && closePairs.has(pairKey(s.email, reader)))));
  return { names: named.map(s => s.name!), others: senders.length - named.length, named: named.map(s => s.id) };
}

// ---- Reads ----

export async function pactReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.campus_pact') is not null and to_regclass('public.deal_pledge') is not null as ok");
  return row.ok;
}

/**
 * The pairs among these addresses marked close (level 3 either way in tie_level_v, the organizer's old "close" included).
 * Before the people graph exists nobody is close.
 */
export async function closePairsOf(q: Q, reader: string, senders: string[]): Promise<Set<string>> {
  if (!senders.length) return new Set();
  const { rows: [ready] } = await q.query<{ ok: boolean }>("select to_regclass('public.tie_level_v') is not null as ok");
  if (!ready.ok) return new Set();
  const { rows } = await q.query<{ a: string; b: string }>(
    `select ca.email as a, cb.email as b from tie_level_v t join contact ca on ca.id=t.from_id join contact cb on cb.id=t.to_id
      where t.level=3 and ((ca.email=$1 and cb.email=any($2)) or (cb.email=$1 and ca.email=any($2)))`, [reader, senders]);
  return new Set(rows.map(r => pairKey(r.a, r.b)));
}

export const dealKey = (slug: string) => `deal:${slug}`;
export function dealOf(eventKey: string): Deal | null {
  const m = /^deal:(.+)$/.exec(eventKey);
  return m ? DEALS[m[1]] ?? null : null;
}
/** The address's key: an HMAC under the server secret, so two people typing the same address reach the same party. */
export const emailKey = (email: string) => createHmac('sha256', sessionSecret()).update(`pact-email:${email.trim().toLowerCase()}`).digest('base64url');

/**
 * A pick expires three hours before the event starts, or at its start for a pick made after that (design D9).
 */
export function deadlineOf(eventKey: string, madeAt: Date): Date | null {
  const deal = dealOf(eventKey);
  if (!deal) return null;
  const start = Date.parse(deal.startsAt), cut = start - 3 * HOUR;
  return new Date(madeAt.getTime() < cut ? cut : start);
}
export const waitMinutes = (env: Record<string, string | undefined> = process.env) => {
  const n = Number(env.PACT_MAIL_WAIT_MINUTES);
  return env.PACT_MAIL_WAIT_MINUTES?.trim() && Number.isFinite(n) && n >= 0 ? n : 120;
};
/** When a pick made now may go out: after the wait, or at once when the deadline is less than three hours off. */
export function sendAfterFor(eventKey: string, now: Date): Date {
  const deadline = deadlineOf(eventKey, now);
  if (deadline && deadline.getTime() - now.getTime() < 3 * HOUR) return now;
  return new Date(now.getTime() + waitMinutes() * 60_000);
}

export type Party = { id: string; eventKey: string; personId: string | null; email: string | null; name: string | null; provenAt: string | null };
export const PARTY = `id, event_key as "eventKey", person_id as "personId", email, name, proven_at as "provenAt"`;
/** The key "Don't send me these" is kept under: the address's, or for a person with an account, their own. */
export const optKey = (party: Pick<Party, 'email' | 'personId'>) => emailKey(party.email ?? `person:${party.personId}`);

export async function partyById(q: Q, id: string): Promise<Party | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { rows: [row] } = await q.query<Party>(`select ${PARTY} from campus_pact_party where id=$1`, [id]);
  return row ?? null;
}
/** The party for this address on this event, made when new. A name given is kept; none given keeps the old one. */
export async function partyOf(q: Q, eventKey: string, email: string, name: string | null = null): Promise<Party> {
  const { rows: [row] } = await q.query<Party>(
    `insert into campus_pact_party(event_key,email,email_key,name) values($1,$2,$3,$4)
     on conflict (event_key,email_key) where email_key is not null do update set name=coalesce(excluded.name,campus_pact_party.name), email=excluded.email
     returning ${PARTY}`, [eventKey, email, emailKey(email), name?.trim() || null]);
  return row;
}

/**
 * The event's lock. On a listed event its plan's row is taken first, in the order `resettle` takes them (plan row, then
 * this), so a pick and a plan answer at once wait for each other instead of deadlocking.
 */
export async function lock(q: Q, eventKey: string) {
  const listing = /^listing:([0-9a-f-]{36})$/.exec(eventKey)?.[1];
  if (listing) await q.query('select 1 from campus_intent_plan where listing_id=$1 order by id for update', [listing]);
  await q.query('select pg_advisory_xact_lock(hashtext($1))', [`pact:${eventKey}`]);
}
export async function log(q: Q, eventKey: string, kind: string, o: { pact?: string; party?: string; detail?: Record<string, unknown> }, now: Date) {
  await q.query('insert into campus_pact_log(event_key,kind,pact,party,detail,at) values($1,$2,$3,$4,$5,$6)', [eventKey, kind, o.pact ?? null, o.party ?? null, JSON.stringify(o.detail ?? {}), now.toISOString()]);
}
export async function commit(q: Q, eventKey: string, party: string, type: 'in' | 'maybe' | 'cant', source: 'deal' | 'card' | 'link', now: Date, words: string | null = null) {
  await q.query('insert into campus_pact_commit(event_key,party,type,source,words,at) values($1,$2,$3,$4,$5,$6)', [eventKey, party, type, source, words, now.toISOString()]);
  await log(q, eventKey, `commit:${type}`, { party, detail: { source } }, now);
}
export async function queue(q: Q, party: string, kind: 'prove' | 'invite' | 'on' | 'declined' | 'expired', subject: string, now: Date) {
  await q.query('insert into campus_pact_mail(party,kind,subject,send_after,created_at) values($1,$2,$3,$4,$4) on conflict do nothing', [party, kind, subject, now.toISOString()]);
}
/** The listed event behind a `listing:` key, or null. */
export const listingOf = (eventKey: string) => /^listing:([0-9a-f-]{36})$/.exec(eventKey)?.[1] ?? null;
/**
 * Whether a party is going: on a deal, pledged; on a listed event, a person with an account in an outing on it, or a
 * guest confirmed in an earlier match who has not said Can't since.
 */
export async function isGoing(q: Q, party: Party): Promise<boolean> {
  const deal = dealOf(party.eventKey), listing = listingOf(party.eventKey);
  if (deal) return !!party.email && (await q.query('select 1 from deal_pledge where slug=$1 and email=$2', [deal.slug, party.email])).rows.length > 0;
  if (!listing) return false;
  if (party.personId) return (await q.query('select 1 from campus_outing_member where listing_id=$1 and person_id=$2', [listing, party.personId])).rows.length > 0;
  const { rows: [row] } = await q.query<{ ok: boolean }>(`select exists(select 1 from campus_pact_match m, jsonb_array_elements(m.parties) x where m.event_key=$1 and x->>'party'=$3)
      and coalesce((select c.type from campus_pact_commit c where c.party=$2::uuid order by c.at desc, c.id desc limit 1),'')<>'cant' as ok`, [party.eventKey, party.id, party.id]);
  return row.ok;
}
/** When the event starts: the deal's time, or the listing's. Null for an event that is not there. */
export async function startOf(q: Q, eventKey: string): Promise<number | null> {
  const deal = dealOf(eventKey), listing = listingOf(eventKey);
  if (deal) return Date.parse(deal.startsAt);
  if (!listing) return null;
  const { rows: [row] } = await q.query<{ at: string }>('select starts_at as at from campus_listing where id=$1', [listing]);
  return row ? Date.parse(row.at) : null;
}
/** When a pick made now may go out, from the event's start: after the wait, or at once with under three hours to the deadline. */
export function sendAfterFrom(start: number, now: Date): Date {
  const cut = start - 3 * HOUR, deadline = now.getTime() < cut ? cut : start;
  return deadline - now.getTime() < 3 * HOUR ? now : new Date(now.getTime() + waitMinutes() * 60_000);
}
/** The addresses going to the event: on a deal, its pledges. */
async function goingOf(q: Q, eventKey: string): Promise<Set<string>> {
  const deal = dealOf(eventKey);
  if (!deal) return new Set();
  const { rows } = await q.query<{ email: string }>('select email from deal_pledge where slug=$1', [deal.slug]);
  return new Set(rows.map(r => r.email));
}
function slugOf(eventKey: string): string {
  const deal = dealOf(eventKey);
  if (!deal) throw new CampusError('This event takes no picks.');
  return deal.slug;
}

/**
 * The people a person may add on a deal: those who said I'm in there, and those whose Maybe is proven. With the name
 * each gave, when they gave one. Shown only inside the sheet (spec "Who can be added on a deal page").
 */
export async function deckOf(q: Q, slug: string): Promise<{ email: string; name: string | null }[]> {
  const { rows } = await q.query<{ email: string; name: string | null }>(
    `with maybe as (
       select p.email, p.name from campus_pact_party p
        where p.event_key=$1 and p.email is not null and p.proven_at is not null
          and (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1)='maybe')
     select d.email, (select p.name from campus_pact_party p where p.event_key=$1 and p.email=d.email) as name
       from deal_pledge d where d.slug=$2
     union select email, name from maybe`, [dealKey(slug), slug]);
  return rows;
}

/** An animal for a person (public/animals/01..48), the same each time for the same party. */
export function faceOf(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 48 + 1;
}

/** Someone in the sheet: a handle that means nothing outside this event, a first name, and whether they are in. */
export type DeckCard = { id: string; name: string; face: number; in: boolean;
  /** For a classmate's deck: 'maybe' when their last answer is Maybe, null when they have not said (deal-people-from-the-class D3). Unset: said Maybe. */
  said?: 'maybe' | null };
/**
 * The deck as the sheet shows it (Open Question 2b, default yes): the people who said I'm in or Maybe here and gave a
 * first name, by their party's id. Never an address. Without `me`'s own card.
 */
export async function deckCards(q: Q, slug: string, me: string | null): Promise<DeckCard[]> {
  const { rows } = await q.query<{ id: string; name: string; in: boolean; fid: string }>(
    `select p.id, p.name, exists(select 1 from deal_pledge d where d.slug=$2 and d.email=p.email) as in, ${FACE_ID} as fid
       from campus_pact_party p
      where p.event_key=$1 and p.email is not null and p.name is not null and p.email is distinct from $3
        and (exists(select 1 from deal_pledge d where d.slug=$2 and d.email=p.email)
             or (p.proven_at is not null and (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1)='maybe'))
      order by p.created_at`, [dealKey(slug), slug, me]);
  return rows.map(({ fid, ...r }) => ({ ...r, face: faceOf(fid) }));
}
/** The id a party's face is drawn from: their directory card's when they have one, else the party's own. */
export const FACE_ID = `coalesce((select c.id::text from contact c where c.email=p.email), p.id::text)`;
/** The addresses behind deck handles, for this event only. */
export async function emailsOf(q: Q, slug: string, ids: string[]): Promise<string[]> {
  const ok = ids.filter(id => /^[0-9a-f-]{36}$/.test(id));
  if (!ok.length) return [];
  const { rows } = await q.query<{ email: string }>('select email from campus_pact_party where event_key=$1 and id=any($2) and email is not null', [dealKey(slug), ok]);
  return rows.map(r => r.email);
}

/** One person's own side of a deal: their last answer, their words, their live picks, and who they were confirmed with. */
export type Mine = { party: string; name: string | null; face: number; proven: boolean; last: 'in' | 'maybe' | 'cant' | null; words: string | null;
  picks: { id: string; name: string | null; face: number; status: 'pending' | 'accepted'; asked: boolean }[]; with: string[] };
export async function mineOn(q: Q, slug: string, email: string): Promise<Mine | null> {
  const eventKey = dealKey(slug);
  const { rows: [p] } = await q.query<{ id: string; name: string | null; fid: string; proven: boolean; last: Mine['last']; words: string | null }>(
    `select p.id, p.name, ${FACE_ID} as fid, p.proven_at is not null as proven,
            (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1) as last,
            (select c.words from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1) as words
       from campus_pact_party p where p.event_key=$1 and p.email_key=$2`, [eventKey, emailKey(email)]);
  if (!p) return null;
  const { rows: picks } = await q.query<{ id: string; name: string | null; status: 'pending' | 'accepted'; asked: boolean; fid: string }>(
    `select r.id, r.name, k.status, k.invite_id is not null as asked, ${FACE_ID.replace(/p\./g, 'r.')} as fid from campus_pact k join campus_pact_party r on r.id=k.recipient
      where k.sender=$1 and k.status in ('pending','accepted') order by k.created_at`, [p.id]);
  const { rows: matches } = await q.query<{ parties: { party: string; with: string[] }[] }>('select parties from campus_pact_match where event_key=$1 order by at', [eventKey]);
  // Open Question 1, default: "It's on" names the people confirmed together, both ways.
  const together = new Set<string>();
  for (const m of matches) for (const x of m.parties) {
    if (x.party === p.id) x.with.forEach(w => together.add(w));
    else if (x.with.includes(p.id)) together.add(x.party);
  }
  for (const k of picks) if (k.status === 'accepted') together.add(k.id);
  together.delete(p.id);
  const { rows: names } = together.size ? await q.query<{ name: string }>('select name from campus_pact_party where id=any($1) and name is not null order by name', [[...together]]) : { rows: [] };
  return { party: p.id, name: p.name, face: faceOf(p.fid), proven: p.proven, last: p.last, words: p.words, picks: picks.map(({ fid, ...k }) => ({ ...k, face: faceOf(fid) })), with: names.map(n => n.name) };
}

// ---- Writes. Each takes the event's lock, writes the log, and settles. ----

/**
 * I'm in from the deal page (design D0d): pledged at once, with the first name the sheet asks for, so the people who
 * said Maybe can pick them. Whoever was waiting on this person is settled now; nothing is sent to them.
 * `from`: the party whose shared link brought them, kept for the record.
 */
export async function inFor(db: Db, o: { slug: string; email: string; name?: string | null; from?: string | null; now?: Date }) {
  const now = o.now ?? new Date(), eventKey = dealKey(o.slug);
  if (!DEALS[o.slug]) throw new CampusError('This event takes no picks.');
  return db.tx(async q => {
    await lock(q, eventKey);
    const party = await partyOf(q, eventKey, o.email, o.name ?? null);
    await pledge(q, o.slug, o.email);
    await commit(q, eventKey, party.id, 'in', o.from ? 'link' : 'deal', now);
    if (o.from && o.from !== party.id) await log(q, eventKey, 'from-link', { party: party.id, detail: { from: o.from } }, now);
    const { rows } = await q.query<{ id: string }>(`update campus_pact set status='accepted', closed_at=$2 where recipient=$1 and status='pending' returning id`, [party.id, now.toISOString()]);
    for (const r of rows) await log(q, eventKey, 'accepted', { pact: r.id, party: party.id, detail: { by: 'in' } }, now);
    await settlePacts(q, eventKey, now);
    return { party: party.id };
  });
}

/**
 * Maybe on a deal, or Bring someone after I'm in (design D0b, D0d): the sender's own address and up to three people from
 * the deck. After Maybe a pick is a condition; after I'm in it is an invitation (the sender is in already, and is
 * offered only the people who said Maybe). The picks wait for the sender to prove the address ("Send your
 * invitations"); a proven sender's picks wait two hours. Someone already in is sent nothing and holds the condition at
 * once. Picking again someone taken off before anything was sent brings them back. A Maybe may also be only words.
 */
export async function nameThem(db: Db, o: { slug: string; email: string; name?: string | null; picks: string[]; words?: string | null; answer?: 'in' | 'maybe'; now?: Date;
  /** The sender is a classmate on their personal link (deal-people-from-the-class D6): their picks name them when they are invitations. */
  named?: boolean;
  /** Classmates the sender may pick besides the deck, by directory address, with the name to call them by (D3). */
  classmates?: Map<string, string> }) {
  const now = o.now ?? new Date(), eventKey = dealKey(o.slug), answer = o.answer ?? 'maybe', words = o.words?.trim().slice(0, 200) || null;
  if (!DEALS[o.slug]) throw new CampusError('This event takes no picks.');
  const picks = [...new Set(o.picks.map(p => p.trim().toLowerCase()))].filter(p => p !== o.email);
  if (!picks.length && !(answer === 'maybe' && words)) throw new CampusError('Add someone first.');
  return db.tx(async q => {
    await lock(q, eventKey);
    const sender = await partyOf(q, eventKey, o.email, o.name ?? null);
    const { rows: held } = await q.query<{ id: string; recipient: string; email: string; status: string; inviteId: string | null }>(
      `select k.id, k.recipient, r.email, k.status, k.invite_id as "inviteId" from campus_pact k join campus_pact_party r on r.id=k.recipient where k.sender=$1`, [sender.id]);
    const live = held.filter(h => h.status === 'pending' || h.status === 'accepted');
    const fresh = picks.filter(p => !live.some(h => h.email === p));
    if (fresh.some(p => held.some(h => h.email === p && (h.status !== 'released' || h.inviteId)))) throw new CampusError('You already asked them.');
    const deck = new Set((await deckOf(q, o.slug)).map(d => d.email));
    if (fresh.some(p => !deck.has(p) && !o.classmates?.has(p))) throw new CampusError('Only people who said I’m in or Maybe here can be added.');
    if (live.length + fresh.length > MOST) throw new CampusError('Three is the most.');
    const going = await goingOf(q, eventKey), proven = !!sender.provenAt;
    if (answer === 'in' && fresh.some(p => going.has(p))) throw new CampusError('They’re in already.');
    if (answer === 'in') {
      if (!going.has(o.email)) {
        await pledge(q, o.slug, o.email);
        await commit(q, eventKey, sender.id, 'in', 'deal', now);
      }
    } else await commit(q, eventKey, sender.id, 'maybe', 'deal', now, words);
    if (!fresh.length) { await settlePacts(q, eventKey, now); return { party: sender.id, proven }; }
    // What the pick is, fixed now (D6): an invitation when the sender is in, a condition after Maybe; named from a personal link.
    const kind = answer === 'in' ? 'invite' : 'condition', named = !!o.named && proven;
    for (const email of fresh) {
      const recipient = await partyOf(q, eventKey, email, deck.has(email) ? null : o.classmates?.get(email) ?? null);
      const status = going.has(email) ? 'accepted' : 'pending';
      // A named invitation goes ten minutes after the tap, so a slip can still be taken back (D7).
      const sendAfter = status !== 'pending' || !proven ? null : (kind === 'invite' && named ? new Date(now.getTime() + 10 * 60_000) : sendAfterFor(eventKey, now)).toISOString();
      const { rows: [pact] } = await q.query<{ id: string }>(
        `insert into campus_pact(event_key,sender,recipient,status,source,send_after,created_at,kind,named) values($1,$2,$3,$4,'deal',$5,$6,$7,$8)
         on conflict (sender,recipient) do update set status=excluded.status, send_after=excluded.send_after, created_at=excluded.created_at, closed_at=null, kind=excluded.kind, named=excluded.named
         returning id`, [eventKey, sender.id, recipient.id, status, sendAfter, now.toISOString(), kind, named]);
      await log(q, eventKey, 'picked', { pact: pact.id, party: sender.id, detail: { status, kind, named } }, now);
    }
    if (!proven) await queue(q, sender.id, 'prove', sender.id, now);
    await settlePacts(q, eventKey, now);
    return { party: sender.id, proven };
  });
}

/** The sender pressed "Send your invitations": their picks start the wait. */
export async function prove(db: Db, partyId: string, now: Date = new Date()): Promise<Party | null> {
  return db.tx(async q => {
    const party = await partyById(q, partyId);
    if (!party) return null;
    await lock(q, party.eventKey);
    if (!party.provenAt) {
      await q.query('update campus_pact_party set proven_at=$2 where id=$1', [party.id, now.toISOString()]);
      await q.query(`update campus_pact set send_after=$2 where sender=$1 and status='pending' and send_after is null and invite_id is null`, [party.id, sendAfterFor(party.eventKey, now).toISOString()]);
      await log(q, party.eventKey, 'proven', { party: party.id }, now);
      await settlePacts(q, party.eventKey, now);
    }
    return party;
  });
}

/**
 * The reader's answer from the invitation's page. One answer answers every pending pick of this reader on the event.
 * A yes counts the reader (they named nobody) and confirms whoever it makes it on for; a no tells each sender once.
 */
export async function answerInvite(db: Db, partyId: string, yes: boolean, now: Date = new Date()): Promise<{ eventKey: string; slug: string | null } | null> {
  return db.tx(async q => {
    const reader = await partyById(q, partyId);
    if (!reader) return null;
    await lock(q, reader.eventKey);
    const slug = dealOf(reader.eventKey)?.slug ?? null;
    if (!slug && !listingOf(reader.eventKey)) return null;
    await q.query('update campus_pact_party set proven_at=coalesce(proven_at,$2) where id=$1', [reader.id, now.toISOString()]);
    const { rows: pacts } = await q.query<{ id: string; sender: string }>(
      `update campus_pact set status=$2, closed_at=$3 where recipient=$1 and status='pending' returning id, sender`, [reader.id, yes ? 'accepted' : 'declined', now.toISOString()]);
    await q.query(`update campus_pact_invite set answer=$2, answered_at=$3 where reader=$1 and answer is null`, [reader.id, yes ? 'yes' : 'no', now.toISOString()]);
    for (const p of pacts) await log(q, reader.eventKey, yes ? 'accepted' : 'declined', { pact: p.id, party: reader.id }, now);
    await commit(q, reader.eventKey, reader.id, yes ? 'in' : 'cant', 'link', now);
    if (!yes) for (const p of pacts) {
      const sender = await partyById(q, p.sender);
      if (sender && (sender.email || sender.personId) && !await isGoing(q, sender)) await queue(q, p.sender, 'declined', p.id, now);
    }
    await settlePacts(q, reader.eventKey, now);
    return { eventKey: reader.eventKey, slug };
  });
}

/**
 * Can't, from the deal page: kept as a commitment, the person's own picks are taken back, and someone who had said I'm in
 * leaves the count (the button sits beside Bring someone once they are in).
 */
export async function cantFor(db: Db, slug: string, email: string, now: Date = new Date()) {
  const eventKey = dealKey(slug);
  return db.tx(async q => {
    await lock(q, eventKey);
    const party = await partyOf(q, eventKey, email);
    await commit(q, eventKey, party.id, 'cant', 'deal', now);
    const { rows: gone } = await q.query('delete from deal_pledge where slug=$1 and email=$2 returning email', [slug, email]);
    if (gone.length) await log(q, eventKey, 'unpledged', { party: party.id }, now);
    await releaseAll(q, party.id, now);
  });
}
/**
 * The admin takes someone off a deal's list: they leave the count, and the log keeps who they were, when they had
 * joined and who took them off (kind 'removed'). Nothing else of theirs is touched. False when they were not on it.
 */
export async function removeFor(db: Db, slug: string, email: string, by: string, now: Date = new Date()): Promise<boolean> {
  const eventKey = dealKey(slug);
  return db.tx(async q => {
    await lock(q, eventKey);
    const { rows: [gone] } = await q.query<{ joined: string }>('delete from deal_pledge where slug=$1 and email=$2 returning created_at as joined', [slug, email]);
    if (gone) await log(q, eventKey, 'removed', { detail: { email, joined: new Date(gone.joined).toISOString(), by } }, now);
    return !!gone;
  });
}
export async function releaseAll(q: Q, sender: string, now: Date) {
  const { rows } = await q.query<{ id: string; eventKey: string }>(`update campus_pact set status='released', closed_at=$2 where sender=$1 and status='pending' returning id, event_key as "eventKey"`, [sender, now.toISOString()]);
  for (const r of rows) await log(q, r.eventKey, 'released', { pact: r.id, party: sender }, now);
}

/** Go anyway (after a no, or no answer): in, as if they had pressed I'm in. */
export async function goAnyway(db: Db, partyId: string, now: Date = new Date()): Promise<{ slug: string | null } | null> {
  const listed = await partyById(db, partyId);
  if (listed?.personId && listingOf(listed.eventKey)) {
    const { inOnListing } = await import('./pact-listing');
    await inOnListing(db, listed.personId, listingOf(listed.eventKey)!, now);
    return { slug: null };
  }
  return db.tx(async q => {
    const party = await partyById(q, partyId);
    if (!party?.email) return null;
    await lock(q, party.eventKey);
    const slug = slugOf(party.eventKey);
    await q.query('update campus_pact_party set proven_at=coalesce(proven_at,$2) where id=$1', [party.id, now.toISOString()]);
    await pledge(q, slug, party.email);
    await commit(q, party.eventKey, party.id, 'in', 'link', now);
    await settlePacts(q, party.eventKey, now);
    return { slug };
  });
}

/** Taking a person off (pressing their tab). A pick still in the wait sends nothing. */
export async function release(db: Db, senderId: string, recipientEmail: string, now: Date = new Date()): Promise<boolean> {
  return db.tx(async q => {
    const sender = await partyById(q, senderId);
    if (!sender) return false;
    await lock(q, sender.eventKey);
    const { rows: [pact] } = await q.query<{ id: string }>(
      `update campus_pact k set status='released', closed_at=$3 from campus_pact_party r
        where k.sender=$1 and k.recipient=r.id and r.email=$2 and k.status='pending' returning k.id`, [sender.id, recipientEmail.trim().toLowerCase(), now.toISOString()]);
    if (pact) await log(q, sender.eventKey, 'released', { pact: pact.id, party: sender.id }, now);
    return !!pact;
  });
}

/** "Don't send me these": no later invitation to this address. The senders are not told. */
export async function optOut(db: Db, partyId: string, now: Date = new Date()): Promise<boolean> {
  return db.tx(async q => {
    const party = await partyById(q, partyId);
    if (!party?.email && !party?.personId) return false;
    await q.query('insert into campus_pact_optout(email_key,at) values($1,$2) on conflict do nothing', [optKey(party), now.toISOString()]);
    await log(q, party.eventKey, 'opted-out', { party: party.id }, now);
    return true;
  });
}

/**
 * Works out who is confirmed on the event and puts the newly confirmed in: pledged on a deal, written as one match,
 * and each told "It's on" once. Call inside a transaction holding the event's lock.
 */
export async function settlePacts(q: Q, eventKey: string, now: Date): Promise<string[]> {
  if (listingOf(eventKey)) return (await import('./pact-listing')).settleListing(q, eventKey, now);
  const slug = slugOf(eventKey), going = await goingOf(q, eventKey);
  const { rows: parties } = await q.query<{ id: string; email: string | null; proven: boolean; last: string | null }>(
    `select p.id, p.email, p.proven_at is not null as proven,
            (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1) as last
       from campus_pact_party p where p.event_key=$1`, [eventKey]);
  const { rows: pacts } = await q.query<{ sender: string; recipient: string }>(`select sender, recipient from campus_pact where event_key=$1 and status in ('pending','accepted')`, [eventKey]);
  const names = new Map<string, string[]>();
  for (const k of pacts) names.set(k.sender, [...names.get(k.sender) ?? [], k.recipient]);
  const match = parties.map(p => {
    const mine = names.get(p.id) ?? [];
    const said = p.proven && ((p.last === 'maybe' && mine.length > 0) || p.last === 'in');
    return { id: p.id, going: !!p.email && going.has(p.email), said, names: p.last === 'maybe' ? mine : [] };
  });
  const set = confirmed(match);
  const fresh = parties.filter(p => set.has(p.id) && p.email && !going.has(p.email));
  if (!fresh.length) return [];
  for (const p of fresh) await pledge(q, slug, p.email!);
  const record = fresh.map(p => {
    const held = (names.get(p.id) ?? []).filter(n => set.has(n));
    return { party: p.id, with: held, conditions: held.length ? [{ kind: 'people', source: 'deal' }] : [] };
  });
  const { rows: [m] } = await q.query<{ id: string }>('insert into campus_pact_match(event_key,parties,at) values($1,$2,$3) returning id', [eventKey, JSON.stringify(record), now.toISOString()]);
  for (const p of fresh) {
    await log(q, eventKey, 'confirmed', { party: p.id, detail: { match: m.id } }, now);
    await queue(q, p.id, 'on', m.id, now);
  }
  return fresh.map(p => p.id);
}

/** Picks still pending at their deadline expire quietly; each sender not in by then is told once, with Go anyway. */
export async function expirePacts(db: Db, now: Date = new Date()): Promise<number> {
  const { rows: events } = await db.query<{ eventKey: string }>(`select distinct event_key as "eventKey" from campus_pact where status='pending'`);
  let n = 0;
  for (const { eventKey } of events) {
    const start = await startOf(db, eventKey);
    if (start === null) continue;
    const cut = new Date(start - 3 * HOUR).toISOString();
    if (now.getTime() < start - 3 * HOUR) continue;
    n += await db.tx(async q => {
      await lock(q, eventKey);
      // Made before the cut: expire at the cut. Made after it: at the start.
      const { rows } = await q.query<{ id: string; sender: string; recipient: string }>(
        `update campus_pact set status='expired', closed_at=$2 where event_key=$1 and status='pending' and (created_at < $3::timestamptz or $2::timestamptz >= $4::timestamptz) returning id, sender, recipient`,
        [eventKey, now.toISOString(), cut, new Date(start).toISOString()]);
      for (const r of rows) await log(q, eventKey, 'expired', { pact: r.id, party: r.sender }, now);
      for (const sender of new Set(rows.map(r => r.sender))) {
        const party = await partyById(q, sender);
        if (party && (party.email || party.personId) && party.provenAt && !await isGoing(q, party)) await queue(q, sender, 'expired', sender, now);
      }
      // A friend's address typed on the card (design D9), unanswered: removed once no live pick points at it.
      if (listingOf(eventKey)) {
        const { rows: gone } = await q.query<{ id: string }>(
          `update campus_pact_party p set email=null, email_key=null, name=null where p.id=any($1::uuid[]) and p.person_id is null and p.email is not null
             and not exists(select 1 from campus_pact k where k.recipient=p.id and k.status in ('pending','accepted'))
             and not exists(select 1 from campus_pact_commit c where c.party=p.id) returning p.id`, [rows.map(r => r.recipient)]);
        for (const g of gone) await log(q, eventKey, 'address-deleted', { party: g.id }, now);
      }
      return rows.length;
    });
  }
  return n;
}

/**
 * Gathers each reader's due picks into invitations (design D0c; deal-people-from-the-class D7). Only picks whose own
 * wait is over go. A named invitation (from someone in, on their personal link) goes alone, outside the daily limit;
 * the other due picks of that reader go as one email, at most one a day. Someone already in, or opted out, gets none.
 */
export async function gatherInvites(db: Db, now: Date = new Date()): Promise<number> {
  const { rows: readers } = await db.query<{ reader: string; eventKey: string }>(
    `select distinct recipient as reader, event_key as "eventKey" from campus_pact where status='pending' and invite_id is null and send_after <= $1`, [now.toISOString()]);
  let made = 0;
  for (const { reader, eventKey } of readers) {
    made += await db.tx(async q => {
      await lock(q, eventKey);
      const party = await partyById(q, reader);
      if (!party?.email && !party?.personId) return 0;
      if (await isGoing(q, party)) {
        // In already: nothing to ask, and the picks hold.
        await q.query(`update campus_pact set status='accepted', closed_at=$2 where recipient=$1 and status='pending'`, [reader, now.toISOString()]);
        await settlePacts(q, eventKey, now);
        return 0;
      }
      const { rows: [out] } = await q.query<{ out: boolean }>('select exists(select 1 from campus_pact_optout where email_key=$1) as out', [optKey(party)]);
      if (out.out) return 0;
      const { rows: due } = await q.query<{ pact: string; id: string; email: string | null; name: string | null; forced: boolean }>(
        `select k.id as pact, s.id, s.email, s.name, (k.named and k.kind='invite') as forced from campus_pact k join campus_pact_party s on s.id=k.sender
          where k.recipient=$1 and k.status='pending' and k.invite_id is null and k.send_after <= $2 order by k.created_at`, [reader, now.toISOString()]);
      const send = async (senders: typeof due, closePairs: Set<string>) => {
        const from = pactFromFor(senders, party.email ?? '', closePairs);
        const { rows: [invite] } = await q.query<{ id: string }>(
          'insert into campus_pact_invite(event_key,reader,named,counted,queued_at) values($1,$2,$3,$4,$5) returning id', [eventKey, reader, from.named, from.others, now.toISOString()]);
        await q.query('update campus_pact set invite_id=$2 where id=any($1)', [senders.map(s => s.pact), invite.id]);
        await queue(q, reader, 'invite', invite.id, now);
        await log(q, eventKey, 'invite-queued', { party: reader, detail: { invite: invite.id, named: from.named.length, counted: from.others, alone: senders.length === 1 && senders[0].forced } }, now);
      };
      let n = 0;
      for (const one of due.filter(s => s.forced)) { await send([one], new Set()); n++; }
      const rest = due.filter(s => !s.forced);
      if (!rest.length) return n;
      // The daily limit counts only the gathered emails, never a named invitation sent alone.
      const { rows: [recent] } = await q.query<{ any: boolean }>(
        `select exists(select 1 from campus_pact_invite i where i.reader=$1 and i.queued_at > $2
           and not exists(select 1 from campus_pact k where k.invite_id=i.id and k.named and k.kind='invite')) as any`, [reader, new Date(now.getTime() - 24 * HOUR).toISOString()]);
      if (recent.any) return n;
      // On a listed event senders are people with accounts and no address here: counted, never named.
      await send(rest, party.email ? await closePairsOf(q, party.email, rest.flatMap(s => s.email ? [s.email] : [])) : new Set());
      return n + 1;
    });
  }
  return made;
}
