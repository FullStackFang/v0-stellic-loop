import 'server-only';
import type { Db, Q } from '../db';
import type { Mail, Sender } from '../email/resend';
import { pledgeCount, type Deal } from '../deal/pledge';
import { appUrl } from '../url';
import { createHmac } from 'node:crypto';
import { sessionSecret } from '../session';
import { readSigned, signed } from './intent-mail';
import { closePairsOf, dealKey, dealOf, expirePacts, faceOf, gatherInvites, isGoing, listingOf, optKey, pactFromFor, partyById } from './pact';
import { pactDeclinedMail, pactExpiredMail, pactInviteMail, pactOnMail, pactProveMail, pactSender, type PactAbout, type PactLinks, type PactMail } from './pact-mail';

// The "I'd go with…" queue (openspec im-in-if, design D8 and D0c), in the shape of the want emails: rows are queued as
// things happen (lib/campus/pact.ts), and the 15-minute run (app/api/cron/intent-mail) expires picks past their deadline,
// gathers due picks into one invitation per reader, and sends what is due, each once, trying up to four times.
// With PACT_MAIL_SENDING off, or no provider, rows still queue and nothing is sent.

export const pactMailOn = (env: Record<string, string | undefined> = process.env) => env.PACT_MAIL_SENDING === 'on';
/** `address`: a person's own address, for people with accounts on a listed event (the sign-in provider's). */
export type PactCarrier = { email: Sender | null; from?: string; address?: (personId: string) => Promise<string | null> };
export type PactRun = { expired: number; gathered: number; sent: number; failed: number; retrying: number };

// ---- Signed links: an action, a party, its event. Nothing about a sender. ----

export type PactAction = 'if' | 'prove' | 'go' | 'stop';
const ACTIONS: PactAction[] = ['if', 'prove', 'go', 'stop'];
export const pactToken = (action: PactAction, partyId: string, eventKey: string) => signed('pact-link:', [action, partyId, eventKey]);
export function readPactToken(token: string): { action: PactAction; partyId: string; eventKey: string } | null {
  const [action, partyId, eventKey] = readSigned('pact-link:', token) ?? [];
  if (!ACTIONS.includes(action as PactAction) || typeof partyId !== 'string' || typeof eventKey !== 'string') return null;
  return { action: action as PactAction, partyId, eventKey };
}
const linkUrl = (action: Exclude<PactAction, 'if'>, partyId: string, eventKey: string) => appUrl(`/api/if-link/${pactToken(action, partyId, eventKey)}`);

/** What an email says about a deal, in the deal's own time zone. */
export function aboutDeal(deal: Deal, going: number): PactAbout {
  const at = new Date(deal.startsAt), part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: deal.tz, ...o }).format(at);
  const step = deal.steps.find(s => going < s.at) ?? deal.steps[deal.steps.length - 1];
  return {
    title: deal.title,
    // The deal's picture is 5:2; the email wants a square. Without one the email reads the same.
    photo: null,
    date: { month: part({ month: 'short' }), day: part({ day: 'numeric' }), full: part({ weekday: 'long', month: 'long', day: 'numeric' }) },
    time: part({ hour: 'numeric', minute: '2-digit' }),
    where: deal.where.split(',')[0],
    // A perk has no count to reach (at 0): the count's own goals are the organizer's, not the guests'.
    offer: deal.perk ? { line: deal.perk, at: 0 } : step ? { line: step.offer, at: step.at } : null,
    going,
  };
}
function linksFor(partyId: string, eventKey: string, page: string): PactLinks {
  const ask = pactToken('if', partyId, eventKey);
  return { yes: appUrl(`/if/${ask}?a=yes`), no: appUrl(`/if/${ask}?a=no`), page, stop: linkUrl('stop', partyId, eventKey), privacy: appUrl('/privacy') };
}

/** What an email or the answer page says about an event, and where its page is: the deal page, or a listed event's own link. */
export type EventView = { about: PactAbout; page: string; slug: string | null };
export async function eventView(q: Q, eventKey: string): Promise<EventView | null> {
  const deal = dealOf(eventKey), listing = listingOf(eventKey);
  if (deal) return { about: aboutDeal(deal, await pledgeCount(q, deal.slug)), page: appUrl(`/deal/${deal.slug}`), slug: deal.slug };
  if (!listing) return null;
  const { rows: [l] } = await q.query<{ title: string; startsAt: string; tz: string; place: string | null; link: string | null; campus: string; going: number }>(
    `select l.title, l.starts_at as "startsAt", c.tz, coalesce(pl.name, l.place_text) as place, coalesce(l.link, l.source_url) as link, c.slug as campus,
            (select count(*)::int from campus_outing_member m where m.listing_id=l.id) as going
       from campus_listing l join campus c on c.id=l.campus_id left join campus_place pl on pl.id=l.place_id where l.id=$1`, [listing]);
  if (!l) return null;
  return { about: aboutListing(l), page: l.link ?? appUrl(`/c/${l.campus}`), slug: null };
}
/** What an email says about a listed event, in its campus's time zone. No deal, no picture. */
export function aboutListing(l: { title: string; startsAt: string; tz: string; place: string | null; going: number }): PactAbout {
  const at = new Date(l.startsAt), part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: l.tz, ...o }).format(at);
  return {
    title: l.title, photo: null,
    date: { month: part({ month: 'short' }), day: part({ day: 'numeric' }), full: part({ weekday: 'long', month: 'long', day: 'numeric' }) },
    time: part({ hour: 'numeric', minute: '2-digit' }), where: (l.place ?? 'See the event').split(',')[0], offer: null, going: l.going,
  };
}

// ---- The link a person shares after I'm in (design D0d). It carries them, so the page it opens can name them: they sent it. ----

/**
 * The code on a shared link, short so the link reads cleanly: 12 letters and digits signed from the sender's party on
 * this deal. It carries nothing; the page finds the sender among the deal's own parties. Links sent before carry the
 * long form (body.signature), and are still read.
 */
export const fromToken = (partyId: string, slug: string) => fromCode(partyId, dealKey(slug));
const fromCode = (partyId: string, eventKey: string) => createHmac('sha256', sessionSecret()).update(`pact-from:${eventKey}:${partyId}`).digest('hex').slice(0, 12);
const SHORT = /^[0-9a-f]{12}$/;
/** The sender of a shared link, when they are in and gave a name; otherwise nothing is said. */
export async function fromOf(q: Q, token: string | undefined, slug: string): Promise<{ id: string; name: string; face: number } | null> {
  const eventKey = dealKey(slug);
  let partyId: unknown = null;
  if (token && SHORT.test(token)) {
    const { rows } = await q.query<{ id: string }>('select id from campus_pact_party where event_key=$1', [eventKey]);
    partyId = rows.find(row => fromCode(row.id, eventKey) === token)?.id ?? null;
  } else if (token) {
    const [id, key] = readSigned('pact-from:', token) ?? [];
    partyId = key === eventKey ? id : null;
  }
  if (typeof partyId !== 'string') return null;
  const party = await partyById(q, partyId);
  if (!party?.email || party.eventKey !== eventKey) return null;
  // A classmate says I'm in without typing a name: they are called by the name the class directory has for them.
  const { rows: [row] } = await q.query<{ name: string | null }>(
    `select coalesce($3::text, c.preferred, split_part(c.name, ' ', 1)) as name from deal_pledge d left join contact c on c.email = d.email where d.slug=$1 and d.email=$2`,
    [slug, party.email, party.name]);
  return row?.name ? { id: party.id, name: row.name, face: faceOf(party.id) } : null;
}

// ---- The reader's side: everything /if/[token] shows comes from this one read (design D7 as changed). ----

/** `email`: the reader's address when Loopd holds it on the party (a deal, or a typed friend); null for a person with an account. */
export type InviteView = { partyId: string; eventKey: string; slug: string | null; page: string; about: PactAbout; who: string; one: boolean; answer: 'yes' | 'no' | null; going: boolean; email: string | null };
/**
 * The invitation as its reader may see it. A sender's name is selected only when the two are marked close; everyone
 * else is counted. Null for a token that is not an invitation, or a party with no address and no account.
 */
export async function inviteView(q: Q, token: string): Promise<InviteView | null> {
  const link = readPactToken(token);
  if (!link || link.action !== 'if') return null;
  const reader = await partyById(q, link.partyId), event = await eventView(q, link.eventKey);
  if (!event || !reader || (!reader.email && !reader.personId) || reader.eventKey !== link.eventKey) return null;
  const { rows: senders } = await q.query<{ id: string; email: string | null; name: string | null; forced: boolean }>(
    `select s.id, s.email, s.name, (k.named and k.kind='invite') as forced from campus_pact k join campus_pact_party s on s.id=k.sender
      where k.recipient=$1 and k.invite_id is not null and k.status not in ('released') order by k.created_at`, [reader.id]);
  const from = pactFromFor(senders, reader.email ?? '', reader.email ? await closePairsOf(q, reader.email, senders.flatMap(s => s.email ? [s.email] : [])) : new Set());
  const { rows: [last] } = await q.query<{ answer: 'yes' | 'no' | null }>('select answer from campus_pact_invite where reader=$1 order by queued_at desc limit 1', [reader.id]);
  return { partyId: reader.id, eventKey: reader.eventKey, slug: event.slug, page: event.page, about: event.about, ...pactSender(from), answer: last?.answer ?? null, going: await isGoing(q, reader), email: reader.email };
}
/** The first GET of the page: a rough "opened", nothing else. */
export async function openInvite(q: Q, partyId: string, now: Date = new Date()) {
  await q.query('update campus_pact_invite set opened_at=$2 where reader=$1 and opened_at is null', [partyId, now.toISOString()]);
}

const ATTEMPTS = 4, BATCH = 50, CLAIM_MS = 120_000;
type Row = { party: string; kind: 'prove' | 'invite' | 'on' | 'declined' | 'expired'; subject: string; attempts: number; eventKey: string; email: string | null; personId: string | null; provenAt: string | null };

/** The email for one queued row, or null when what it was about is over. */
async function compose(db: Db, row: Row, event: EventView): Promise<{ mail: PactMail; stop: string } | null> {
  const links = linksFor(row.party, row.eventKey, event.page), about = event.about, party = await partyById(db, row.party);
  if (!party) return null;
  const going = () => isGoing(db, party);
  const go = linkUrl('go', row.party, row.eventKey);
  if (row.kind === 'prove') {
    if (row.provenAt) return null;
    return { mail: pactProveMail(about, { ...links, send: linkUrl('prove', row.party, row.eventKey) }), stop: links.stop };
  }
  if (row.kind === 'invite') {
    if (await going()) return null;
    const { rows: [out] } = await db.query<{ out: boolean }>('select exists(select 1 from campus_pact_optout where email_key=$1) as out', [optKey(party)]);
    if (out.out) return null;
    // Counted from the picks still standing, so a pick taken back since it was gathered is in neither the names nor the count.
    const { rows: picks } = await db.query<{ named: boolean; name: string | null; forced: boolean }>(
      `select s.id = any(i.named) as named, s.name, (k.named and k.kind='invite') as forced from campus_pact k join campus_pact_party s on s.id=k.sender join campus_pact_invite i on i.id=k.invite_id
        where k.invite_id=$1 and k.status='pending' order by k.created_at`, [row.subject]);
    if (!picks.length) return null;
    const names = picks.filter(p => p.named && p.name).map(p => p.name!);
    // A named invitation goes alone and says the sender is in (deal-people-from-the-class D7).
    return { mail: pactInviteMail({ names, others: picks.length - names.length, in: picks.length === 1 && picks[0].forced && names.length === 1 }, about, links), stop: links.stop };
  }
  if (row.kind === 'on') {
    const { rows: [match] } = await db.query<{ parties: { party: string }[] }>('select parties from campus_pact_match where id=$1', [row.subject]);
    if (!match) return null;
    const others = match.parties.map(p => p.party).filter(id => id !== row.party);
    const { rows } = others.length ? await db.query<{ name: string }>('select name from campus_pact_party where id=any($1) and name is not null order by name', [others]) : { rows: [] };
    return { mail: pactOnMail(rows.map(r => r.name), about, { ...links, no: links.page }), stop: links.stop };
  }
  if (await going()) return null;
  if (row.kind === 'declined') {
    const { rows: [who] } = await db.query<{ name: string | null }>('select r.name from campus_pact k join campus_pact_party r on r.id=k.recipient where k.id=$1', [row.subject]);
    return { mail: pactDeclinedMail(who?.name ?? null, about, { ...links, go }), stop: links.stop };
  }
  const { rows: names } = await db.query<{ name: string }>(
    `select r.name from campus_pact k join campus_pact_party r on r.id=k.recipient where k.sender=$1 and k.status='expired' and r.name is not null order by k.created_at`, [row.party]);
  return { mail: pactExpiredMail(names.map(n => n.name), about, { ...links, go }), stop: links.stop };
}

/** Expires picks at their deadline, gathers due invitations, and sends what is due. */
export async function drainPactMail(db: Db, carrier: PactCarrier, o: { now?: Date; budgetMs?: number } = {}): Promise<PactRun> {
  const now = o.now ?? new Date(), at = now.toISOString(), stopAt = Date.now() + (o.budgetMs ?? 30_000);
  const run: PactRun = { expired: await expirePacts(db, now), gathered: await gatherInvites(db, now), sent: 0, failed: 0, retrying: 0 };
  const from = carrier.from ?? process.env.PACT_MAIL_FROM ?? process.env.INTENT_MAIL_FROM ?? process.env.WHEN_FROM;
  // Without the site's address every link in an email would lead nowhere.
  if (!carrier.email || !from || !appUrl('/').startsWith('https://')) return run;
  const stale = new Date(now.getTime() - CLAIM_MS).toISOString();
  const { rows: waiting } = await db.query<{ id: string }>(
    `select id from campus_pact_mail where sent_at is null and attempts<$1 and send_after<=$2 and (claimed_at is null or claimed_at<$3) order by created_at,id limit $4`, [ATTEMPTS, at, stale, BATCH]);
  const set = (id: string, sql: string, values: unknown[] = []) => db.query(`update campus_pact_mail set ${sql} where id=$1`, [id, ...values]);
  for (const { id } of waiting) {
    if (Date.now() > stopAt) break;
    const { rows: [row] } = await db.query<Row>(
      `update campus_pact_mail m set claimed_at=$2, attempts=m.attempts+1 from campus_pact_party p
        where m.id=$1 and p.id=m.party and m.sent_at is null and m.attempts<$4 and (m.claimed_at is null or m.claimed_at<$3)
        returning m.party, m.kind, m.subject, m.attempts, p.event_key as "eventKey", p.email, p.person_id as "personId", p.proven_at as "provenAt"`, [id, at, stale, ATTEMPTS]);
    if (!row) continue;
    // A person with an account is written to at their own address, asked for only now; one that cannot be asked waits.
    let to = row.email;
    if (!to && row.personId && carrier.address) {
      try { to = await carrier.address(row.personId); } catch { await set(id, 'claimed_at=null,last_error=$2', ['address']); run.retrying++; continue; }
    }
    const event = await eventView(db, row.eventKey);
    const composed = event && to ? await compose(db, row, event) : null;
    if (!composed) { await set(id, `attempts=$2,claimed_at=null,last_error='over'`, [ATTEMPTS]); continue; }
    const address = from.replace(/^.*<([^>]+)>\s*$/, '$1').trim();
    const mail: Mail = { id, from: `"Loopd" <${address}>`, to: to!, subject: composed.mail.subject, text: composed.mail.text, html: composed.mail.html, unsubscribeUrl: composed.stop };
    const sent = await carrier.email(mail).catch(() => ({ ok: false as const, retry: true }));
    if (sent.ok) {
      await set(id, 'sent_at=$2,claimed_at=null', [at]);
      if (row.kind === 'invite') await db.query('update campus_pact_invite set sent_at=$2 where id=$1', [row.subject, at]);
      run.sent++;
    } else if (sent.retry) {
      await set(id, 'claimed_at=null,last_error=$2', ['provider']);
      if (row.attempts >= ATTEMPTS) run.failed++; else run.retrying++;
    } else { await set(id, `attempts=$2,claimed_at=null,last_error='refused'`, [ATTEMPTS]); run.failed++; }
  }
  return run;
}
