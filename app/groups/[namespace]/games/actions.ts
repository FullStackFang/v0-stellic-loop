'use server';

import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { clubTz, dayOf, dayStart } from '@/lib/games/clock';
import { BIT, markPlayed } from '@/lib/games/store';
import { answerTot, type Split } from '@/lib/games/this-or-that';
import { answerGo, type GoReply } from '@/lib/games/would-you-go';
import { clubGames } from './club-games';

// The club games' saves (openspec club-games-nyt D4–D6). Each asks afresh who is playing and checks the club's gate:
// a member of the club at `namespace` (bound by the page), never anyone else.

const uuid = /^[0-9a-f-]{36}$/i;

async function member(namespace: string) {
  const principal = await getPortalPrincipal();
  if (!principal) throw new Error('Sign in first.');
  const games = await clubGames(principal, { namespace });
  if (typeof games === 'string' || !games.member) throw new Error('Join the club to play.');
  const tz = await clubTz(db(), games.club), now = new Date();
  return { personId: principal.personId, games, now, day: dayOf(tz, now), since: dayStart(tz, now) };
}

/** A This or that pick or skip. Returns the class split (null while there are too few) and whether today's are done. */
export async function answerTotAction(namespace: string, questionId: string, side: string): Promise<{ split: Split; done: boolean }> {
  if (!uuid.test(questionId) || !['left', 'right', 'skip'].includes(side)) throw new Error('Not an answer.');
  const at = await member(namespace);
  return answerTot(db(), at.personId, at.games.club, { questionId, side: side as 'left' | 'right' | 'skip', day: at.day, since: at.since }, at.now);
}

/** A Would you go reply. I'm in joins the want. Returns how many are in now, and whether today's are done. */
export async function answerGoAction(namespace: string, questionId: string, reply: string): Promise<{ count: number; done: boolean }> {
  if (!uuid.test(questionId) || !['in', 'maybe', 'no'].includes(reply)) throw new Error('Not an answer.');
  const at = await member(namespace);
  return answerGo(db(), at.personId, at.games.club, { questionId, reply: reply as GoReply, day: at.day, since: at.since }, at.now);
}

/** A finished round of Who's close counts as playing it today (bit 1). Its answers were saved as they went, by sayAction. */
export async function closeRoundAction(namespace: string): Promise<void> {
  const at = await member(namespace);
  if (!at.games.mine) throw new Error('Sign in with the email the club’s list has for you to play.');
  await markPlayed(db(), at.personId, at.games.club, at.day, BIT.close);
}
