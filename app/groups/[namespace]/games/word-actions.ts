'use server';

import { db } from '@/lib/db';
import { BIT, markPlayed } from '@/lib/games/store';
import { player } from './player';

// The word games' save (public/demo/mockups-games-ideas.html): Class Bee, Class Strands, Fours and Team guesser.

const WORD_GAMES = ['bee', 'strands', 'fours', 'team'] as const;

/** A word game finished, or given up: it counts as played today. */
export async function wordGameDoneAction(namespace: string, game: typeof WORD_GAMES[number]): Promise<void> {
  if (!WORD_GAMES.includes(game)) throw new Error('No such game.');
  const at = await player(namespace);
  await markPlayed(db(), at.personId, at.games.club, at.day, BIT[game]);
}
