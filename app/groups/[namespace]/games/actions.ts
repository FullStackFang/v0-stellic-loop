'use server';

import { db } from '@/lib/db';
import { BIT, markPlayed } from '@/lib/games/store';
import { player as member } from './player';

// The club games' saves (openspec club-games-nyt D4). Each asks afresh who is playing and checks the club's gate:
// a member of the club at `namespace` (bound by the page) or a classmate on its list, never anyone else.

/** A finished round of Who's close counts as playing it today. Its answers were saved as they went, by sayAction. */
export async function closeRoundAction(namespace: string): Promise<void> {
  const at = await member(namespace);
  if (!at.games.mine) throw new Error('Sign in with the email the club’s list has for you to play.');
  await markPlayed(db(), at.personId, at.games.club, at.day, BIT.close);
}

/** The day's crossword, filled in: it counts as played today. */
export async function crosswordDoneAction(namespace: string): Promise<void> {
  const at = await member(namespace);
  await markPlayed(db(), at.personId, at.games.club, at.day, BIT.xw);
}
