import type { Q } from '@/lib/db';
import { profileOf } from '@/lib/campus/linkedin';

// Contacts (openspec people-graph, design D1): one row per email Loopd knows of, with or without an account. The admin's
// marks on them (pull, note) are the founder's private judgement: only admin pages and server jobs read them.

export const COHORTS = { 'emba-nyc-2027': 'EMBA NYC 2027' } as const;
export type Cohort = keyof typeof COHORTS;
/** How much a person pulls people in. 0 is "not marked yet". */
export const PULL = ['Not sure', 'Quiet', 'Joins in', 'Pulls people in'] as const;

export type Contact = {
  id: string; email: string; personId: string | null; name: string | null; preferred: string | null; employer: string | null;
  title: string | null; location: string | null; cohort: string | null; pull: number; note: string; source: string;
  /** Their LinkedIn profile address, as the admin pasted it or they gave it at sign-in. */
  linkedin: string | null;
  /** Whether the admin holds a photo of them (contact_photo, D16). */
  photo: boolean;
  /** How many stated ties, and their summed strength. */
  ties: number; weight: number;
};

const columns = `c.id, c.email, c.person_id as "personId", c.name, c.preferred, c.employer, c.title, c.location, c.cohort, c.pull, c.note, c.source, c.linkedin,
  exists(select 1 from contact_photo p where p.contact_id = c.id) as photo`;

/** The name to call someone by: their preferred first name with their last name; the email's first part with no name. */
export const callName = (contact: Pick<Contact, 'name' | 'preferred'> & { email?: string }) => {
  if (!contact.name) return contact.preferred ?? contact.email?.split('@')[0] ?? 'Someone';
  const [first, ...rest] = contact.name.split(' ');
  return contact.preferred && contact.preferred !== first ? [contact.preferred, ...rest].join(' ') : contact.name;
};

export async function peopleReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.contact_photo') is not null and to_regclass('public.deal_checkin') is not null as ok");
  return row.ok;
}

/** Everyone in a cohort, A–Z, with their stated tie counts. */
export async function contacts(q: Q, cohort: string): Promise<Contact[]> {
  const { rows } = await q.query<Contact>(
    `select ${columns}, count(t.strength)::int as ties, coalesce(sum(t.strength), 0)::int as weight
       from contact c left join (select least(from_id, to_id) as a, greatest(from_id, to_id) as b, max(level) as strength
                               from contact_tie_mark where source = 'organizer' group by 1, 2) t on t.a = c.id or t.b = c.id
      where c.cohort = $1 group by c.id order by c.name, c.email`, [cohort]);
  return rows;
}

/** Everyone placed in a group (an official club's people, openspec official-club D8), A–Z, with their stated tie counts. */
export async function placedContacts(q: Q, group: { orgId: string; loopId: string }): Promise<Contact[]> {
  const { rows } = await q.query<Contact>(
    `select ${columns}, count(t.strength)::int as ties, coalesce(sum(t.strength), 0)::int as weight
       from contact c join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2
       left join (select least(from_id, to_id) as a, greatest(from_id, to_id) as b, max(level) as strength
                    from contact_tie_mark where source = 'organizer' group by 1, 2) t on t.a = c.id or t.b = c.id
      group by c.id order by c.name, c.email`, [group.orgId, group.loopId]);
  return rows;
}

export async function contactById(q: Q, id: string): Promise<Contact | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows: [row] } = await q.query<Contact>(`select ${columns}, 0 as ties, 0 as weight from contact c where c.id = $1`, [id]);
  return row ?? null;
}

export async function setPull(q: Q, id: string, pull: number): Promise<void> {
  if (!Number.isInteger(pull) || pull < 0 || pull > 3) throw new Error('Pull is 0 to 3');
  await q.query('update contact set pull = $2 where id = $1', [id, pull]);
}

export async function setNote(q: Q, id: string, note: string): Promise<void> {
  await q.query('update contact set note = $2 where id = $1', [id, note.trim().slice(0, 1000)]);
}

/** Sets or clears (empty) a contact's LinkedIn. Refuses anything that is not a profile address, and an address someone else has. */
export async function setLinkedin(q: Q, id: string, typed: string): Promise<void> {
  const profile = typed.trim() ? profileOf(typed) : null;
  if (typed.trim() && !profile) throw new Error('That is not a LinkedIn profile address (linkedin.com/in/…).');
  const { rows: [taken] } = await q.query<{ name: string | null; email: string }>('select name, email from contact where linkedin = $1 and id <> $2', [profile, id]);
  if (taken) throw new Error(`${taken.name ?? taken.email} already has that LinkedIn.`);
  await q.query('update contact set linkedin = $2 where id = $1', [id, profile]);
}

/**
 * LinkedIn addresses pasted in bulk, one person per line: the address and the person's email or name, in any order
 * ("Xiao Fang https://linkedin.com/in/…"). A name counts only when it is one person's in the cohort. Returns the lines
 * it could not use, so they can be fixed and pasted again.
 */
export async function pasteLinkedins(q: Q, cohort: string, pasted: string): Promise<{ set: number; left: string[] }> {
  const people = await contacts(q, cohort);
  const plain = (text: string) => text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[^a-z@.\s-]/g, ' ').split(/\s+/).filter(word => /[a-z@]/.test(word)).join(' ');
  const byName = new Map<string, Contact[]>();
  for (const person of people) for (const name of new Set([person.name, callName(person)].filter(Boolean).map(name => plain(name!)))) byName.set(name, [...(byName.get(name) ?? []), person]);
  let set = 0; const left: string[] = [];
  for (const line of pasted.split(/\r?\n/).map(each => each.trim()).filter(Boolean)) {
    const address = line.match(/(?:https?:\/\/)?(?:[a-z]{1,3}\.)?linkedin\.com\/in\/[^\s,;|]+/i)?.[0];
    const rest = address ? line.replace(address, ' ') : line;
    const email = rest.match(/[^\s,;|<>]+@[^\s,;|<>]+/)?.[0]?.toLowerCase();
    const found = email ? people.filter(person => person.email === email) : byName.get(plain(rest.replace(/[,;|<>\t]/g, ' '))) ?? [];
    if (!address || found.length !== 1) { left.push(line); continue; }
    try { await setLinkedin(q, found[0].id, address); set++; } catch { left.push(line); }
  }
  return { set, left };
}

/** A contact's photo, a small JPEG, or null. Only admin pages ask for it. */
export async function photoOf(q: Q, id: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows: [row] } = await q.query<{ image: Uint8Array }>('select image from contact_photo where contact_id = $1', [id]);
  return row ? Buffer.from(row.image) : null;
}

/** The contact for a typed email, made if new (a pledge, an invitation). Never links an account: anyone can type an address. */
export async function contactFor(q: Q, email: string, source: 'pledge' | 'invite'): Promise<string> {
  const { rows: [row] } = await q.query<{ id: string }>(
    `insert into contact (email, source) values (lower(btrim($1)), $2)
     on conflict (email) do update set email = excluded.email returning id`, [email, source]);
  return row.id;
}

/**
 * Links a signed-in person to the contact with their verified email (design D8), making the contact if there is none.
 * A contact already linked keeps its first account; a person already linked to another contact is left as is.
 * Asked on every signed-in page, so each person is tried once per server process.
 */
const tried = new Set<string>();
export async function linkContact(q: Q, personId: string, verifiedEmail: string | null): Promise<void> {
  const email = verifiedEmail?.trim().toLowerCase();
  if (!email || tried.has(personId)) return;
  tried.add(personId);
  await q.query(
    `insert into contact (email, person_id, linked_at, source)
       select $2, $1, now(), 'sign_in' where not exists (select 1 from contact where person_id = $1)
     on conflict (email) do update set person_id = excluded.person_id, linked_at = now() where contact.person_id is null`,
    [personId, email]);
}

/** For tests: forget which people were tried. */
export const forgetLinkTries = () => tried.clear();
