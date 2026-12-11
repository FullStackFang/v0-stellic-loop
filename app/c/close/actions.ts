'use server';

import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { clubAt } from '@/lib/clubs/official';
import { guessTie, mayAnswer, sayTie, type GameLevel } from '@/lib/people/close-game';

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

/**
 * A classmate's own answer in one club's game, from them to the other (openspec official-club D8). `club` is the club's
 * namespace, bound by the page; `a` must be the classmate playing, and both must be placed in that club.
 */
export async function sayAction(club: string, a: string, b: string, level: number): Promise<void> {
  const viewer = await campusViewer();
  if (!viewer || !fine(a, b, level)) throw new Error('Not a pair.');
  const scope = await clubAt(db(), club);
  if (!scope || !await mayAnswer(db(), scope, viewer.personId, a, b)) throw new Error('You can only answer for yourself, about your club.');
  await sayTie(db(), a, b, level);
}
