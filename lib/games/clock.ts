import type { Q } from '@/lib/db';
import { localParts, zoned } from '@/lib/campus/time';

// A club's day (openspec club-games-nyt, D1): games, limits and streaks turn over at midnight in the club's timezone.

/** A club has no campus of its own: it takes the timezone of the campus its wants are on, else New York (the EMBA class). */
export const DEFAULT_TZ = 'America/New_York';

export async function clubTz(q: Q, club: { orgId: string }): Promise<string> {
  const { rows: [row] } = await q.query<{ tz: string }>(
    'select c.tz from campus_intent i join campus c on c.id = i.campus_id where i.org_id = $1 order by i.created_at limit 1', [club.orgId]);
  return row?.tz ?? DEFAULT_TZ;
}

/** The date ('YYYY-MM-DD') on the club's clock. */
export const dayOf = (tz: string, at: Date) => localParts(tz, at).date;

/** The instant the club's day began. */
export const dayStart = (tz: string, at: Date) => zoned(tz, `${dayOf(tz, at)}T00:00`);

/** The days between two dates, as whole days. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** A date moved by n days. */
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Milliseconds until the next midnight on the club's clock: when new questions come. */
export function untilMidnight(tz: string, at: Date): number {
  return zoned(tz, `${addDays(dayOf(tz, at), 1)}T00:00`).getTime() - at.getTime();
}

/** "7h 12m" for the "New questions in" line. */
export function hoursLeft(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** "Thursday, December 11" on the club's clock. */
export function longDate(tz: string, at: Date): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(at);
}
