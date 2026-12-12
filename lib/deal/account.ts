import 'server-only';
import type { Q } from '@/lib/db';
import { dealKey, mineOn, partyOf } from '@/lib/campus/pact';
import { passUrl } from './pass';
import { qrGrid } from '@/lib/qr';
import { DEALS, placeOf, type Deal } from './pledge';
import type { BarPassProps } from '@/app/deal/[slug]/bar-pass';

// One person, one I'm in. A deal keeps its sign-ups by email, so the same person could come in twice: once with their
// Cornell address and again signed in with Gmail, or as j.doe@gmail.com and jdoe+loopd@gmail.com. These find the
// sign-up a person already has, so a second one is never made, and so a signed-in person sees their code wherever
// they are in Loopd.

/** The inbox an address reaches: the part after a + is dropped, and Gmail's dots too (Gmail ignores both). */
export function inboxOf(email: string): string {
  const [user, domain = ''] = email.trim().toLowerCase().split('@');
  const base = user.split('+')[0], gmail = domain === 'gmail.com' || domain === 'googlemail.com';
  return `${gmail ? base.replace(/\./g, '') : base}@${gmail ? 'gmail.com' : domain}`;
}

/** The address already in on a deal that reaches the same inbox as this one, or null. */
export async function pledgedAs(q: Q, slug: string, email: string): Promise<string | null> {
  const inbox = inboxOf(email);
  const { rows } = await q.query<{ email: string }>('select email from deal_pledge where slug = $1 order by created_at, email', [slug]);
  return rows.find(row => inboxOf(row.email) === inbox)?.email ?? null;
}

/** Every address an account answers to: the one it signs in with, class-list contacts tied to it, and its own parties. */
export async function accountEmails(q: Q, slug: string, personId: string, signedIn: string | null): Promise<string[]> {
  const { rows } = await q.query<{ email: string }>(
    `select email from contact where person_id = $1 and email is not null
     union select email from campus_pact_party where person_id = $1 and event_key = $2 and email is not null`, [personId, dealKey(slug)]);
  return [...new Set([signedIn, ...rows.map(row => row.email)].filter((email): email is string => !!email).map(email => email.trim().toLowerCase()))];
}

/** The address this account said I'm in with on a deal (the first, if more than one), or null. */
export async function accountPledge(q: Q, slug: string, personId: string, signedIn: string | null): Promise<string | null> {
  const mine = new Set((await accountEmails(q, slug, personId, signedIn)).map(inboxOf));
  if (!mine.size) return null;
  const { rows } = await q.query<{ email: string }>('select email from deal_pledge where slug = $1 order by created_at, email', [slug]);
  return rows.find(row => mine.has(inboxOf(row.email)))?.email ?? null;
}

/**
 * The address an I'm in should be kept under: the account's own sign-up when it has one, else one already in that
 * reaches the same inbox, else the address as typed.
 */
export async function inAs(q: Q, slug: string, typed: string, account: { personId: string; email: string | null } | null): Promise<string> {
  return (account ? await accountPledge(q, slug, account.personId, account.email) : null) ?? await pledgedAs(q, slug, typed) ?? typed;
}

const fmt = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(new Date(iso));
/** When a deal ends; without an end, three hours after it starts (as its page guesses). */
export const endOf = (deal: Deal) => deal.endsAt ?? new Date(Date.parse(deal.startsAt) + 3 * 3600e3).toISOString();

/** The code a person shows at the bar, for a deal with a pass they are in; null otherwise. `name` overrides the sheet's. */
export async function passFor(q: Q, slug: string, email: string, o: { place?: number | null; name?: string | null; now?: Date } = {}): Promise<BarPassProps | null> {
  const deal = DEALS[slug];
  if (!deal?.pass) return null;
  const place = o.place ?? await placeOf(q, slug, email);
  if (!place) return null;
  // Someone who said I'm in before the people sheet came (the plain email field) has no party yet: their code needs one.
  const mine = await mineOn(q, slug, email) ?? (await partyOf(q, dealKey(slug), email), await mineOn(q, slug, email));
  if (!mine) return null;
  const end = endOf(deal), now = o.now ?? new Date();
  const day = (iso: string) => fmt(iso, deal.tz, { year: 'numeric', month: 'numeric', day: 'numeric' });
  const time = (iso: string) => fmt(iso, deal.tz, { hour: 'numeric', minute: '2-digit' });
  const hours = `${time(deal.startsAt)} – ${time(end)}`, shortDay = fmt(deal.startsAt, deal.tz, { weekday: 'short', month: 'short', day: 'numeric' });
  const venue = deal.where.split(',')[0];
  return {
    slug, headline: deal.perk ?? deal.title, name: o.name ?? mine.name, face: mine.face, place, art: deal.passArt ?? null,
    line: `${venue} · ${day(now.toISOString()) === day(deal.startsAt) ? `today until ${time(end)}` : `${shortDay}, ${hours}`}`,
    dated: `${venue} · ${shortDay} · ${hours}`,
    grid: qrGrid(passUrl(mine.party, slug)),
  };
}

/** The codes a signed-in person holds for deals not over yet, soonest first: what their main page shows. */
export async function passesOf(q: Q, personId: string, signedIn: string | null, now = new Date()): Promise<(BarPassProps & { title: string })[]> {
  const open = Object.values(DEALS).filter(deal => deal.pass && Date.parse(endOf(deal)) > now.getTime()).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const passes = await Promise.all(open.map(async deal => {
    const email = await accountPledge(q, deal.slug, personId, signedIn);
    const pass = email ? await passFor(q, deal.slug, email, { now }) : null;
    return pass && { ...pass, title: deal.title };
  }));
  return passes.filter(pass => pass !== null);
}
