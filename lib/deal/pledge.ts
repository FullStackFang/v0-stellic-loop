import type { Q } from '@/lib/db';

// A group deal anyone reaches from a QR code (/deal/[slug]): they type a school email and say "I'm in". No sign-in;
// the organizer reads the list (table deal_pledge) and writes to people by hand. public/demo/mockups-granny-annies.html.

export type Step = { at: number; label: string; offer: string; was?: string };
export type Deal = { slug: string; title: string; startsAt: string; tz: string; where: string; at: [number, number]; organizer: string; host: string; about: string; steps: Step[];
  /** The venue's picture; a stand-in until the venue sends its own. */
  photo: string; area: string };

export const DEALS: Record<string, Deal> = {
  'granny-annies': {
    slug: 'granny-annies',
    title: 'Innovation Wrap Up',
    startsAt: '2026-12-12T22:45:00Z', // Saturday 5:45pm in New York
    tz: 'America/New_York',
    where: "Granny Annie's, 425 Main St",
    at: [40.7586086, -73.9528404],
    area: 'Roosevelt Island',
    // A stand-in (Unsplash, free to use) until Granny Annie's sends a photo of its own room.
    photo: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=1200&q=75&auto=format&fit=crop',
    organizer: 'Stephen',
    host: 'Stephen Fang',
    about: "End the semester with Cornell Tech at Granny Annie's. Say you're in with your Cornell email. At 20 of us, everyone gets two drinks for $12; at 40, the bar opens the back room and puts out fries.",
    steps: [
      { at: 20, label: '20+ of you', offer: '2 drinks for $12', was: '$20 at the bar' },
      { at: 40, label: '40+ of you', offer: '+ the back room & fries on the house' },
    ],
  },
};

/** The cookie that remembers, on this phone, which email said I'm in to a deal. */
export const cookieName = (slug: string) => `loopd_deal_${slug.replace(/-/g, '_')}`;

/** A Cornell address (cornell.edu or any of its subdomains), lower-cased; null when it is not one. */
export function schoolEmail(typed: string): string | null {
  const email = typed.trim().toLowerCase();
  if (email.length > 120) return null;
  return /^[^\s@]+@([a-z0-9-]+\.)*cornell\.edu$/.test(email) ? email : null;
}

/** Says I'm in; saying it twice is the same as once. Returns the count after. */
export async function pledge(q: Q, slug: string, email: string): Promise<number> {
  await q.query('insert into deal_pledge(slug,email) values($1,$2) on conflict do nothing', [slug, email]);
  return pledgeCount(q, slug);
}

export async function pledgeCount(q: Q, slug: string): Promise<number> {
  const { rows: [row] } = await q.query<{ n: number }>('select count(*)::int as n from deal_pledge where slug=$1', [slug]);
  return row.n;
}

/** This email's place in line (1 = first in), or null when it has not said I'm in. */
export async function placeOf(q: Q, slug: string, email: string): Promise<number | null> {
  const { rows: [row] } = await q.query<{ n: number | null }>(
    `select (select count(*)::int from deal_pledge o where o.slug=p.slug and (o.created_at, o.email) <= (p.created_at, p.email)) as n
       from deal_pledge p where p.slug=$1 and p.email=$2`, [slug, email]);
  return row?.n ?? null;
}

export async function dealReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.deal_pledge') is not null as ok");
  return row.ok;
}
