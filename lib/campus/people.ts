import 'server-only';
import { clerkClient } from '@clerk/nextjs/server';
import type { Db, Q } from '../db';
import { clerkIssuer, clerkPortalConfigured } from '../emba/clerk-identity';
import { UNNAMED } from '../emba/member-name';
import { ANIMALS, CUSTOM, PREMIUM } from './animals';
import { builtAnimals, NEEDS_PREMIUM, schoolsOfPerson } from './animal-tiers';
import { hasInk } from './ink';
import { CampusError } from './errors';
import { listCampuses, type Campus } from './listings';
import { FIRST_PART, schoolOf, schoolOfEmail } from './schools';
import { nearestCampus, type Point } from './sections';

/**
 * The campus a person belongs to (design D21). They are placed the first time they are seen, at the school their
 * verified email ends in, and stay there. Null for an address at no school: that person has no campus.
 * Where the school has more than one campus they are placed at the one nearest `near`, which is where they seem to be
 * (openspec loop-nyc-campus, design D2); with nothing to go on, at the school's FIRST_PART (New York for Cornell), else the school itself.
 */
export async function campusOf(db: Db, who: { personId: string; verifiedEmail: string | null }, near?: Point | null): Promise<Campus | null> {
  const placed = async () => (await db.query<{ id: string }>('select campus_id as id from campus_person where person_id=$1', [who.personId])).rows[0]?.id;
  // The campuses and where the person is placed are read together.
  const [campuses, first] = await Promise.all([listCampuses(db), placed()]);
  let id = first;
  if (!id) {
    const school = schoolOfEmail(campuses, who.verifiedEmail);
    if (!school) return null;
    const home = nearestCampus(campuses.filter(each => schoolOf(each.slug) === school.slug), near) ?? campuses.find(each => each.slug === FIRST_PART[school.slug]) ?? school;
    await db.query('insert into campus_person(person_id,campus_id) values($1,$2) on conflict do nothing', [who.personId, home.id]);
    id = await placed();
  }
  return campuses.find(campus => campus.id === id) ?? null;
}

/**
 * A person changes which campus of their school is their own ("Change campus" in the account card). Only between the
 * campuses of the school they were placed at: someone not placed, or a campus of another school, is refused.
 */
export async function placeAt(db: Db, personId: string, campusId: string): Promise<void> {
  const campuses = await listCampuses(db), to = campuses.find(campus => campus.id === campusId);
  const now = (await db.query<{ id: string }>('select campus_id as id from campus_person where person_id=$1', [personId])).rows[0]?.id, from = campuses.find(campus => campus.id === now);
  if (!to || !from || schoolOf(to.slug) !== schoolOf(from.slug)) throw new CampusError('That campus is not part of your school.');
  await db.query('update campus_person set campus_id=$2,placed_at=now() where person_id=$1', [personId, to.id]);
}

/** First names, by person. Someone whose name Loopd does not have yet is "Someone". */
export async function firstNames(q: Q, personIds: readonly string[]): Promise<Map<string, { first: string; name: string }>> {
  if (!personIds.length) return new Map();
  const { rows } = await q.query<{ id: string; name: string }>('select id,name from person where id=any($1::uuid[])', [personIds]);
  return new Map(rows.map(row => { const name = row.name === UNNAMED ? 'Someone' : row.name.trim(); return [row.id, { first: name.split(/\s+/)[0], name }]; }));
}

/** The face each person picked: an animal's number, or PHOTO. A person who has not picked is left out. */
export async function pickedFaces(q: Q, personIds: readonly string[]): Promise<Map<string, number>> {
  if (!personIds.length) return new Map();
  const { rows } = await q.query<{ id: string; face: number }>('select person_id as id,face from campus_face where person_id=any($1::uuid[])', [personIds]);
  return new Map(rows.map(row => [row.id, row.face]));
}
/** A person picks their face: one of the animals, a premium one, PHOTO for the photo of their sign-in account, or CUSTOM for the animal they had made. */
export async function pickFace(q: Q, personId: string, face: number, premium = false): Promise<void> {
  if (!Number.isInteger(face) || face < CUSTOM || face >= ANIMALS + PREMIUM.length) throw new CampusError('Pick one of the animals.');
  // A premium animal is for someone who subscribed (`premium` is also true for the admin); one that is off is for nobody.
  const built = face >= 0 ? await builtAnimals(q) : null, tier = built ? built.tiers[face] : 'core', school = built?.schools[face];
  if (tier === 'off') throw new CampusError('Pick one of the animals.');
  // A school's own animal is for people who have that school (and the admin), free unless the admin made it premium.
  if (school && !premium && !(await schoolsOfPerson(q, personId)).includes(school)) throw new CampusError('Pick one of the animals.');
  if (tier === 'premium' && !premium && !(await hasInk(q, personId))) throw new CampusError(NEEDS_PREMIUM);
  if (face === CUSTOM && !(await q.query('select 1 from campus_custom_picture p where p.token=(select coalesce(c.picture,f.token) from (select $1::uuid as id) i left join campus_face c on c.person_id=i.id left join campus_custom_face f on f.person_id=i.id)', [personId])).rows.length) throw new CampusError('Pick one of the animals.');
  await q.query('insert into campus_face(person_id,face) values($1,$2) on conflict(person_id) do update set face=excluded.face,picked_at=now()', [personId, face]);
}

export type Photos =(db: Db, personIds: string[]) => Promise<Record<string, string>>;

/**
 * Photos come from the sign-in account (design D19), read when a page needs them, for people who picked theirs as their face. Loopd keeps no copy. A person with none is left out.
 * Asking is a call to the sign-in provider over the network, and every signed-in page asked it for the viewer's own
 * photo. What it said of a person (their photo's address, or that they have none) is kept in this server's memory for
 * five minutes, so a page asks only for the people it has not just asked about: for most pages, nobody.
 */
const PHOTO_KEPT_MS = 300_000;
const photoKept = new Map<string, { until: number; url: string | null }>();
/** Forgets the photos kept, so the next read asks the provider. For tests. */
export function forgetAccountPhotos() { photoKept.clear(); }
export const accountPhotos: Photos = async (db, personIds) => {
  const issuer = clerkIssuer();
  if (!issuer || !clerkPortalConfigured() || !personIds.length) return {};
  const now = Date.now(), found: Record<string, string> = {}, ask: string[] = [];
  for (const id of new Set(personIds)) { const kept = photoKept.get(id); if (kept && kept.until > now) { if (kept.url) found[id] = kept.url; } else ask.push(id); }
  if (!ask.length) return found;
  const { rows } = await db.query<{ personId: string; subject: string }>('select person_id as "personId",subject from emba_identity i where person_id=any($1::uuid[]) and issuer=$2 and revoked_at is null', [ask, issuer]);
  try {
    const client = await clerkClient(), fresh: Record<string, string> = {};
    for (let at = 0; at < rows.length; at += 100) {
      const part = rows.slice(at, at + 100);
      const { data } = await client.users.getUserList({ userId: part.map(row => row.subject), limit: 100 });
      for (const user of data) { const row = part.find(candidate => candidate.subject === user.id); if (row && user.hasImage && user.imageUrl) fresh[row.personId] = user.imageUrl; }
    }
    // Kept only once the provider has answered for all of them: a failed call is asked again by the next page.
    if (photoKept.size > 5000) photoKept.clear();
    for (const id of ask) photoKept.set(id, { until: now + PHOTO_KEPT_MS, url: fresh[id] ?? null });
    Object.assign(found, fresh);
  } catch { /* A screen with initials is better than no screen. */ }
  return found;
};
