'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { DEALS, cookieName, pledge, schoolEmail } from '@/lib/deal/pledge';

// The two presses of a deal page: I'm in with a typed Cornell email, and "Not you?" to forget it on this phone.

export type Said = { error: string } | null;

export async function pledgeAction(slug: string, _: Said, data: FormData): Promise<Said> {
  if (!DEALS[slug]) return { error: 'This deal is gone.' };
  const email = schoolEmail(String(data.get('email') ?? ''));
  if (!email) return { error: 'Use your Cornell email (ending in cornell.edu).' };
  try { await pledge(db(), slug, email); } catch (error) {
    console.error('deal', error);
    return { error: 'That did not save. Try again.' };
  }
  (await cookies()).set(cookieName(slug), email, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 86400 });
  revalidatePath(`/deal/${slug}`);
  return null;
}

export async function forgetAction(slug: string): Promise<void> {
  (await cookies()).delete(cookieName(slug));
  revalidatePath(`/deal/${slug}`);
}
