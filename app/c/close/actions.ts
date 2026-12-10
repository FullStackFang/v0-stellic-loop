'use server';

import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { guessTie, sayTie, type GameLevel } from '@/lib/people/close-game';

// Saves from Who's close, the phone game (people-graph D20). Each asks afresh who is playing.

const uuid = /^[0-9a-f-]{36}$/i;
const fine = (a: string, b: string, level: number): level is GameLevel => uuid.test(a) && uuid.test(b) && a !== b && [0, 2, 3].includes(level);

/** The organizer's answer: their guess between any two classmates, both ways. */
export async function guessAction(a: string, b: string, level: number): Promise<void> {
  const viewer = await campusViewer();
  if (!viewer?.admin) throw new Error('Only the admin can do this.');
  if (!fine(a, b, level)) throw new Error('Not a pair.');
  await guessTie(db(), a, b, level, viewer.personId);
}

/** A classmate's own answer, from them to the other. `a` must be the classmate playing. */
export async function sayAction(a: string, b: string, level: number): Promise<void> {
  const viewer = await campusViewer();
  if (!viewer || !fine(a, b, level)) throw new Error('Not a pair.');
  const { rows: [mine] } = await db().query<{ id: string }>(
    `select a.id from contact a join contact b on b.id = $3 and b.cohort = a.cohort where a.id = $2 and a.person_id = $1`, [viewer.personId, a, b]);
  if (!mine) throw new Error('You can only answer for yourself, about your class.');
  await sayTie(db(), a, b, level);
}
