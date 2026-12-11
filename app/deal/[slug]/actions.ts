'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { DEALS, cookieName, pledge, schoolEmail } from '@/lib/deal/pledge';
import { CampusError } from '@/lib/campus/errors';
import { cantFor, emailsOf, inFor, mineOn, nameThem, release } from '@/lib/campus/pact';
import { fromOf } from '@/lib/campus/pact-send';

// The presses of a deal page: I'm in with a typed Cornell email, and "Not you?" to forget it on this phone. On a deal
// with the people sheet (openspec im-in-if): I'm in, Maybe with its picks, Bring someone, Can't and Go anyway.

export type Said = { error: string } | null;

export async function pledgeAction(slug: string, _: Said, data: FormData): Promise<Said> {
  if (!DEALS[slug]) return { error: 'This deal is gone.' };
  const email = schoolEmail(String(data.get('email') ?? ''));
  if (!email) return { error: 'Use your Cornell email (ending in cornell.edu).' };
  try { await pledge(db(), slug, email); } catch (error) {
    console.error('deal', error);
    return { error: 'That did not save. Try again.' };
  }
  await remember(slug, email);
  revalidatePath(`/deal/${slug}`);
  return null;
}

export async function forgetAction(slug: string): Promise<void> {
  (await cookies()).delete(cookieName(slug));
  revalidatePath(`/deal/${slug}`);
}

// ---- The people sheet ----

const remember = async (slug: string, email: string) =>
  (await cookies()).set(cookieName(slug), email, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 86400 });
const known = async (slug: string) => schoolEmail((await cookies()).get(cookieName(slug))?.value ?? '');
const firstName = (typed: unknown) => String(typed ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || null;
const BAD_EMAIL = { error: 'Use your Cornell email (ending in cornell.edu).' };

async function run(slug: string, work: () => Promise<void>): Promise<Said> {
  if (!DEALS[slug]?.pact) return { error: 'This deal is gone.' };
  try { await work(); } catch (error) {
    if (error instanceof CampusError) return { error: error.message };
    console.error('deal pact', error);
    return { error: 'That did not save. Try again.' };
  }
  revalidatePath(`/deal/${slug}`);
  return null;
}

/** I'm in from the sheet: a first name and a Cornell email. `from`: the shared link that brought them, if any. */
export async function inAction(slug: string, o: { name: string; email: string; from?: string | null }): Promise<Said> {
  const email = schoolEmail(o.email ?? ''), name = firstName(o.name);
  if (!email) return BAD_EMAIL;
  if (!name) return { error: 'Add your first name, so your friends can find you.' };
  return run(slug, async () => {
    const from = o.from ? await fromOf(db(), o.from, slug) : null;
    await inFor(db(), { slug, email, name, from: from?.id ?? null });
    await remember(slug, email);
  });
}

/**
 * The picks, as the sheet holds them when Done is pressed: `ids` are deck handles. Picks left out are taken back.
 * After I'm in (`in`) the person is known from this phone; after Maybe they give their name and address here.
 */
export async function picksAction(slug: string, o: { answer: 'in' | 'maybe'; ids: string[]; words?: string | null; name?: string; email?: string }): Promise<Said> {
  const email = o.answer === 'in' ? await known(slug) : schoolEmail(o.email ?? '') ?? null, name = firstName(o.name);
  if (!email) return BAD_EMAIL;
  if (o.answer === 'maybe' && !name) return { error: 'Add your first name, so they know it’s you.' };
  const ids = [...new Set(o.ids ?? [])].slice(0, 6);
  return run(slug, async () => {
    const mine = await mineOn(db(), slug, email);
    for (const pick of mine?.picks ?? []) {
      if (pick.status !== 'pending' || ids.includes(pick.id)) continue;
      const [gone] = await emailsOf(db(), slug, [pick.id]);
      if (gone) await release(db(), mine!.party, gone);
    }
    const picks = await emailsOf(db(), slug, ids);
    if (picks.length || o.answer === 'maybe') await nameThem(db(), { slug, email, name, picks, words: o.words, answer: o.answer });
    if (o.answer === 'maybe') await remember(slug, email);
  });
}

/** Can't: from this phone's address, or a typed one. */
export async function cantAction(slug: string, o: { email?: string } = {}): Promise<Said> {
  const email = (o.email ? schoolEmail(o.email) : null) ?? await known(slug);
  if (!email) return BAD_EMAIL;
  return run(slug, async () => {
    await cantFor(db(), slug, email);
    await remember(slug, email);
  });
}

/** Go anyway, from the Maybe line: in now, as I'm in is. */
export async function goAction(slug: string): Promise<Said> {
  const email = await known(slug);
  if (!email) return BAD_EMAIL;
  return run(slug, async () => { await inFor(db(), { slug, email }); });
}
