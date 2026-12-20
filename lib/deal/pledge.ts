import type { Q } from '@/lib/db';
import { UNNAMED } from '@/lib/emba/member-name';
import { logged } from '@/lib/errors/logged';

// A group deal anyone reaches from a QR code (/deal/[slug]): they type a school email and say "I'm in". No sign-in;
// the organizer reads the list (table deal_pledge) and writes to people by hand. public/demo/mockups-granny-annies.html.

export type Step = { at: number; label: string; offer: string; was?: string };
export type Deal = { slug: string; title: string; startsAt: string;
  /** When it ends; without it the page guesses three hours after the start. */
  endsAt?: string; tz: string; where: string; at: [number, number]; organizer: string; host: string; about: string;
  /** The counts it unlocks at; none for a plain RSVP, where saying I'm in is all there is. */
  steps: Step[];
  /** What everyone who says I'm in gets, with no count to reach (Granny Annie's $6 house drafts). */
  perk?: string;
  /** Anyone may say I'm in, with any email, not only a Cornell one. */
  anyone?: boolean;
  /** The group whose Loopd Pay button the page carries: its address (/chip/<this>). Shown only while that group takes gifts. */
  pay?: string;
  /** Once in, the page shows the person's code to show at the bar (public/demo/mockups-bar-code.html, "A, with B's card"). */
  pass?: boolean;
  /** The code's dress ("Wrapped"): the night's fabric around it and its bow on top. Without it the code is plain. */
  passArt?: { fabric: string; bow: string };
  /** The venue's picture; without one the map takes its place. */
  photo?: string; area: string;
  /** The same picture at the size of a ticket's cover (860 wide), for the campus card and its side panel; the page itself keeps `photo`. */
  cover?: string;
  /** The picture a sent link shows in WhatsApp and Messages: a 1200x630 JPEG under 300 KB (WhatsApp shows no WebP and nothing bigger). */
  share?: string;
  /** The host's own logo, square, in place of their initial. */
  hostLogo?: string;
  /** I'm in, Maybe and Can't, with the people sheet (openspec im-in-if), once its tables exist; otherwise the one field. */
  pact?: boolean;
  /** The class it is for (contact.cohort): its classmates get personal links and see the class in the sheet (openspec deal-people-from-the-class). */
  cohort?: string };

export const DEALS: Record<string, Deal> = {
  'granny-annies': {
    slug: 'granny-annies',
    title: 'Innovation Wrap Up',
    startsAt: '2026-12-12T17:00:00Z', // Saturday noon in New York
    endsAt: '2026-12-12T21:00:00Z', // until 4pm
    tz: 'America/New_York',
    where: "Granny Annie's, 425 Main St",
    at: [40.7586086, -73.9528404],
    area: 'Roosevelt Island',
    // The night's own artwork (chatgibbity-hero.png), widened to 5:2 with stretched fabric so a phone's crop keeps it all.
    photo: '/deal/granny-annies.webp', cover: '/deal/granny-annies-card.webp', share: '/deal/granny-annies-share.jpg',
    organizer: 'Stephen',
    host: 'Stephen Fang',
    about: "End the semester with Cornell Tech at Granny Annie's, any time from 12 to 4pm on Saturday. Anyone can come: say you're in, show your code at the bar, and Granny Annie's house drafts are $6 for you all afternoon.",
    anyone: true,
    pass: true,
    // Cut from the night's artwork: a corner of its green fabric and its bow.
    passArt: { fabric: '/deal/granny-annies-fabric.webp', bow: '/deal/granny-annies-bow.webp' },
    perk: '$6 house drafts',
    // The founder's goal: at 40 in, Loopd earns its first dollar.
    steps: [{ at: 40, label: '40+ of you', offer: 'Loopd’s first dollar' }],
    pact: true,
    cohort: 'emba-nyc-2027',
    pay: 'extreme-cheapskates',
  },
  // hum.ai's first pilot with Loopd: groups come and try what it makes. A plain RSVP, no threshold.
  'humai-demo-day': {
    slug: 'humai-demo-day',
    title: 'HumAi Demo Day',
    startsAt: '2026-12-14T18:30:00Z', // Monday 1:30pm in New York
    tz: 'America/New_York',
    where: 'Bloomberg Center, 2 W Loop Rd',
    at: [40.75579, -73.9562],
    area: 'Roosevelt Island',
    organizer: 'Stephen',
    host: 'hum.ai',
    // hum.ai's logo (from the pitch deck): its wordmark on its yellow as the cover, the tile beside Hosted by.
    photo: '/deal/humai-demo-day.webp', share: '/deal/humai-demo-day-share.jpg',
    hostLogo: '/deal/humai-logo.webp',
    about: 'hum.ai is bringing what it builds to Cornell Tech for an afternoon. Come with your group and try it yourselves. Anyone can come: say you\'re in so we know how many to expect, with your Cornell email if you have one.',
    anyone: true,
    steps: [],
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

/** Any email address, lower-cased; null when it is not one. */
export function anyEmail(typed: string): string | null {
  const email = typed.trim().toLowerCase();
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) ? email : null;
}
/** The address a deal takes: any email on a deal open to anyone, else a Cornell one. */
export const dealEmail = (slug: string, typed: string) => DEALS[slug]?.anyone ? anyEmail(typed) : schoolEmail(typed);
/**
 * Who this browser is on a deal: the address its cookie remembers, else the signed-in account's. A cookie kept empty
 * ("Not you?" while signed in) means neither.
 */
export const knownEmail = (slug: string, kept: string | undefined, signedIn: string | null | undefined) =>
  kept !== undefined ? dealEmail(slug, kept) : signedIn ? dealEmail(slug, signedIn) : null;

/** How a visit came, from the address (?via=qr on the printed code); null when it does not say. */
export const viaOf = (said: unknown): string | null => typeof said === 'string' && /^[a-z0-9-]{1,24}$/.test(said) ? said : null;
/** Counts a marked visit ('via_arrived') or the I'm in that followed it ('via_in') in the pact log. Never in the way. */
export async function cameBy(q: Q, slug: string, kind: 'via_arrived' | 'via_in', via: string | null): Promise<void> {
  if (via) await q.query('insert into campus_pact_log(event_key,kind,detail) values($1,$2,$3)', [`deal:${slug}`, kind, JSON.stringify({ via })]).catch(logged('lib/deal/pledge: query', undefined));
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

/**
 * Who has said I'm in, first in first, for the admin alone: each email with a name where Loopd knows one (the Loopd account
 * signed in with that email, else the class directory's contact for it). Nobody else is shown the emails.
 */
export async function pledgers(q: Q, slug: string): Promise<{ email: string; name: string | null; via: string | null }[]> {
  const { rows } = await q.query<{ email: string; name: string | null; via: string | null }>(
    // A guest with no contact row still gave a name on the I'm in sheet (campus_pact_party).
    `select d.email, coalesce(nullif(p.name, $2), c.preferred, c.name,
         (select pp.name from campus_pact_party pp where pp.event_key = 'deal:' || d.slug and lower(pp.email) = lower(d.email) and pp.name is not null order by pp.created_at limit 1)) as name,
         -- Who brought them: the sender of the shared link they said I'm in from (the log's from-link), by first name, to fit the line.
         (select split_part(coalesce(s.name, (select coalesce(sc.preferred, sc.name) from contact sc where sc.email = s.email), split_part(s.email, '@', 1)), ' ', 1) from campus_pact_party me join campus_pact_log l on l.event_key = me.event_key and l.kind = 'from-link' and l.party = me.id
            join campus_pact_party s on s.id::text = l.detail->>'from'
           where me.event_key = 'deal:' || d.slug and lower(me.email) = lower(d.email) order by l.at limit 1) as via
       from deal_pledge d left join contact c on c.email = d.email left join person p on p.id = c.person_id
      where d.slug = $1 order by d.created_at, d.email`, [slug, UNNAMED]);
  return rows;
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
