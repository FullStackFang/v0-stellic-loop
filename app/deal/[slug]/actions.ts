'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { DEALS, cameBy, cookieName, dealEmail, knownEmail, pledge, viaOf } from '@/lib/deal/pledge';
import { campusViewer } from '@/lib/campus/session';
import { CampusError } from '@/lib/campus/errors';
import { cantFor, emailsOf, inFor, mineOn, nameThem, release, removeFor } from '@/lib/campus/pact';
import { fromOf } from '@/lib/campus/pact-send';
import { accountPledge, inAs } from '@/lib/deal/account';
import { OWN_LINK, classEmails, classmateOf, classmateParty, classmatesOf, hasOwnLink, logPrompt, youCookie, type Classmate } from '@/lib/deal/classmates';
import { logged } from '@/lib/errors/logged';

// The presses of a deal page: I'm in with a typed Cornell email, and "Not you?" to forget it on this phone. On a deal
// with the people sheet (openspec im-in-if): I'm in, Maybe with its picks, Bring someone, Can't and Go anyway.

export type Said = { error: string } | null;

export async function pledgeAction(slug: string, _: Said, data: FormData): Promise<Said> {
  if (!DEALS[slug]) return { error: 'This deal is gone.' };
  const typed = dealEmail(slug, String(data.get('email') ?? ''));
  if (!typed) return badEmail(slug);
  let email = typed;
  try {
    // One person, one I'm in: the account's own, or one already in for the same inbox, is kept instead of a second.
    email = await inAs(db(), slug, typed, await account());
    await pledge(db(), slug, email);
  } catch (error) {
    console.error('deal', error);
    return { error: 'That did not save. Try again.' };
  }
  await remember(slug, email);
  await cameBy(db(), slug, 'via_in', viaOf(data.get('via')));
  revalidatePath(`/deal/${slug}`);
  return null;
}

export async function forgetAction(slug: string): Promise<void> {
  const jar = await cookies();
  jar.delete(cookieName(slug));
  jar.delete(youCookie(slug));
  // Signed in, the account would be known again: an empty cookie says this browser is not them either.
  if (await signedInEmail()) await remember(slug, '');
  revalidatePath(`/deal/${slug}`);
}

// ---- The people sheet ----

const remember = async (slug: string, email: string) =>
  (await cookies()).set(cookieName(slug), email, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 86400 });
const signedInEmail = async () => (await campusViewer().catch(logged('deal/[slug]/actions: campusViewer', null)))?.principal?.verifiedEmail ?? null;
/** The signed-in account, for finding the I'm in it already has. */
const account = async () => { const viewer = await campusViewer().catch(logged('deal/[slug]/actions: campusViewer', null)); return viewer ? { personId: viewer.personId, email: viewer.principal.verifiedEmail } : null; };
/** Who this phone is: its cookie's address, else the signed-in account's own I'm in, else the account's address. */
const known = async (slug: string) => {
  const kept = (await cookies()).get(cookieName(slug))?.value, me = kept === undefined ? await account() : null;
  return (me ? await accountPledge(db(), slug, me.personId, me.email).catch(logged('deal/[slug]/actions: accountPledge', null)) : null) ?? knownEmail(slug, kept, await signedInEmail());
};
const firstName = (typed: unknown) => String(typed ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || null;
/** A deal open to anyone takes any email; the others, a Cornell one. */
const badEmail = (slug: string) => ({ error: DEALS[slug]?.anyone ? 'That doesn’t look like an email address.' : 'Use your Cornell email (ending in cornell.edu).' });
/** The classmate this phone is, from their personal link (openspec deal-people-from-the-class D2), or null. */
const classmate = async (slug: string): Promise<Classmate | null> => classmateOf(db(), slug, (await cookies()).get(youCookie(slug))?.value).catch(logged('deal/[slug]/actions: classmateOf', null));
/** A typed address is never a classmate: one that has its own link is refused. */
const ownLink = async (slug: string, email: string) => hasOwnLink(db(), slug, email).catch(logged('deal/[slug]/actions: hasOwnLink', false));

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
export async function inAction(slug: string, o: { name: string; email: string; from?: string | null; via?: string | null }): Promise<Said> {
  const me = await classmate(slug);
  if (me) return run(slug, async () => {
    await classmateParty(db(), slug, me);
    await inFor(db(), { slug, email: me.email, name: me.name });
  });
  const typed = dealEmail(slug, o.email ?? ''), name = firstName(o.name);
  if (!typed) return badEmail(slug);
  if (!name) return { error: 'Add your first name, so your friends can find you.' };
  if (await ownLink(slug, typed)) return { error: OWN_LINK };
  return run(slug, async () => {
    // One person, one I'm in: the account's own, or one already in for the same inbox, is kept instead of a second.
    const email = await inAs(db(), slug, typed, await account());
    const from = o.from ? await fromOf(db(), o.from, slug) : null;
    await inFor(db(), { slug, email, name, from: from?.id ?? null });
    await remember(slug, email);
    await cameBy(db(), slug, 'via_in', viaOf(o.via));
  });
}

/**
 * The picks, as the sheet holds them when Done is pressed: `ids` are deck handles. Picks left out are taken back.
 * After I'm in (`in`) the person is known from this phone; after Maybe they give their name and address here.
 */
export async function picksAction(slug: string, o: { answer: 'in' | 'maybe'; ids: string[]; words?: string | null; name?: string; email?: string }): Promise<Said> {
  const me = await classmate(slug);
  const email = me?.email ?? (o.answer === 'in' ? await known(slug) : dealEmail(slug, o.email ?? '') ?? null), name = me?.name ?? firstName(o.name);
  if (!email) return badEmail(slug);
  if (o.answer === 'maybe' && !name) return { error: 'Add your first name, so they know it’s you.' };
  if (!me && o.answer === 'maybe' && await ownLink(slug, email)) return { error: OWN_LINK };
  const ids = [...new Set(o.ids ?? [])].slice(0, 6);
  return run(slug, async () => {
    if (me) await classmateParty(db(), slug, me);
    const mine = await mineOn(db(), slug, email);
    for (const pick of mine?.picks ?? []) {
      if (pick.status !== 'pending' || ids.includes(pick.id)) continue;
      const [gone] = await emailsOf(db(), slug, [pick.id]);
      if (gone) await release(db(), mine!.party, gone);
    }
    // A known classmate may pick anyone in the class, by the directory's address; everyone else, the deck only.
    const picks = [...await emailsOf(db(), slug, ids), ...me ? await classEmails(db(), slug, ids) : []];
    if (picks.length || o.answer === 'maybe') await nameThem(db(), { slug, email, name, picks, words: o.words, answer: o.answer, ...me ? { named: true, classmates: await classmatesOf(db(), slug) } : {} });
    if (o.answer === 'maybe' && !me) await remember(slug, email);
  });
}

/** Can't: from this phone's address, or a typed one. */
export async function cantAction(slug: string, o: { email?: string } = {}): Promise<Said> {
  const me = await classmate(slug);
  if (me) return run(slug, async () => {
    await classmateParty(db(), slug, me);
    await cantFor(db(), slug, me.email);
  });
  const typed = o.email ? dealEmail(slug, o.email) : null, email = typed ?? await known(slug);
  if (!email) return badEmail(slug);
  if (typed && await ownLink(slug, typed)) return { error: OWN_LINK };
  return run(slug, async () => {
    await cantFor(db(), slug, email);
    await remember(slug, email);
  });
}

/** Go anyway, from the Maybe line: in now, as I'm in is. */
export async function goAction(slug: string): Promise<Said> {
  const me = await classmate(slug), email = me?.email ?? await known(slug);
  if (!email) return badEmail(slug);
  return run(slug, async () => {
    if (me) await classmateParty(db(), slug, me);
    await inFor(db(), { slug, email });
  });
}

/** "Your people first" (design D5): a prompt shown, asked or let go, kept for later. Only for a known classmate. */
export async function promptAction(slug: string, handle: string, what: 'shown' | 'ask' | 'not_now'): Promise<void> {
  const me = await classmate(slug);
  if (!me || !['shown', 'ask', 'not_now'].includes(what) || handle.length > 60) return;
  const mine = await mineOn(db(), slug, me.email);
  if (mine) await logPrompt(db(), slug, mine.party, what, handle).catch(error => console.error('deal prompt', error));
}

/** The admin takes someone off the list (Names, on the deal page). They leave the count; the log keeps the record. */
export async function removeAction(slug: string, email: string): Promise<void> {
  const viewer = await campusViewer().catch(logged('deal/[slug]/actions: campusViewer', null));
  if (!viewer?.admin || !DEALS[slug]) return;
  await removeFor(db(), slug, email, viewer.principal.verifiedEmail ?? viewer.personId);
  revalidatePath(`/deal/${slug}`);
}
