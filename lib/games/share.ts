import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Q } from '@/lib/db';
import { clubAt } from '@/lib/clubs/official';
import { sessionSecret } from '@/lib/session';
import { clubTz } from './clock';
import { gridOn, type Grid } from './today';

// Sharing a day's grid (openspec club-games-nyt D9). The link carries the club, the day and an HMAC of (club, day, person)
// under the server's secret: never the person's id. It opens that person's squares for that day only, never their answers,
// and cannot be changed to another person or another day. The link's page and its picture are public; the club's own
// pages keep their usual gate.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const sign = (club: string, day: string, personId: string) =>
  createHmac('sha256', sessionSecret()).update(`games-share:${club}:${day}:${personId}`).digest('base64url').slice(0, 22);

/** The token for one member's day in one club: '<day>.<signature>'. */
export const shareToken = (club: string, day: string, personId: string) => `${day}.${sign(club, day, personId)}`;
/** The address a member shares. */
export const sharePath = (club: string, day: string, personId: string) => `/c/played/${club}/${shareToken(club, day, personId)}`;

/** What a shared link shows: the club's name, the day and the squares. Null for any token that does not match. */
export type SharedDay = { club: string; name: string; day: string; grid: Grid };

export async function sharedDay(q: Q, club: string, token: string): Promise<SharedDay | null> {
  const [day, sig] = token.split('.');
  if (!day || !sig || !DAY.test(day) || sig.length !== 22) return null;
  const scope = await clubAt(q, club);
  if (!scope) return null;
  // The signature names nobody: it is checked against each member who played in the club that day.
  const { rows } = await q.query<{ personId: string }>(
    `select person_id as "personId" from game_day where org_id = $1 and loop_id = $2 and day = $3 and played > 0`, [scope.orgId, scope.loopId, day]);
  const given = Buffer.from(sig);
  const who = rows.find(row => { const want = Buffer.from(sign(club, day, row.personId)); return want.length === given.length && timingSafeEqual(want, given); });
  if (!who) return null;
  const { rows: [contact] } = await q.query<{ id: string }>(
    `select c.id from contact c join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2 where c.person_id = $3 limit 1`, [scope.orgId, scope.loopId, who.personId]);
  const { grid } = await gridOn(q, { personId: who.personId, contactId: contact?.id ?? null, club: scope, tz: await clubTz(q, scope) }, day);
  return { club, name: scope.name, day, grid };
}
