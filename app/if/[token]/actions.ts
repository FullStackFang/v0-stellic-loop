'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { cookieName } from '@/lib/deal/pledge';
import { answerInvite, partyById } from '@/lib/campus/pact';
import { readPactToken } from '@/lib/campus/pact-send';

// The invitation's two answers (design D11). No session: the token is the reader. Nothing comes back but the page.
export async function answerAction(token: string, yes: boolean): Promise<void> {
  const link = readPactToken(token);
  if (link?.action !== 'if') return;
  const done = await answerInvite(db(), link.partyId, yes);
  if (done?.slug && yes) {
    // The deal page then knows this phone, as it does after its own I'm in.
    const party = await partyById(db(), link.partyId);
    if (party?.email) (await cookies()).set(cookieName(done.slug), party.email, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 86400 });
    revalidatePath(`/deal/${done.slug}`);
  }
  revalidatePath(`/if/${token}`);
}
