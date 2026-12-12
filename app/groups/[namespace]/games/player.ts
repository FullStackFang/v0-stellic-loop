import 'server-only';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { clubTz, dayOf } from '@/lib/games/clock';
import { clubGames } from './club-games';

/**
 * Who is saving a game, asked afresh on every save: a member of the club at `namespace` (bound by the page) or a
 * classmate on its list, never anyone else. Their person, the club's games and today on the club's clock.
 */
export async function player(namespace: string) {
  const principal = await getPortalPrincipal();
  if (!principal) throw new Error('Sign in first.');
  const games = await clubGames(principal, { namespace });
  if (typeof games === 'string') throw new Error('Only classmates on the club’s list can play.');
  const tz = await clubTz(db(), games.club);
  return { personId: principal.personId, games, day: dayOf(tz, new Date()) };
}
