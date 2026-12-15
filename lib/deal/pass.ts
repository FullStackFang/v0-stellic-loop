import 'server-only';
import type { Q } from '@/lib/db';
import { readSigned, signed } from '@/lib/campus/intent-mail';
import { dealKey, faceOf, mineOn, partyById } from '@/lib/campus/pact';
import { LIVE } from '@/lib/live';
import { DEALS, placeOf } from './pledge';

// The code a person shows at the bar once they are in (public/demo/mockups-bar-code.html, "A, with B's card"). It is a
// link to their pass: a bartender's camera opens /deal/[slug]/pass/[token], which says whether the code is good.
// Its own signed prefix, so a shared link's token (pact-from) is never a pass.

export const passToken = (partyId: string, slug: string) => signed('deal-pass:', [partyId, dealKey(slug)]);
/** The live address the code holds, wherever the page was drawn. */
export const passUrl = (partyId: string, slug: string) => `${LIVE}/deal/${slug}/pass/${passToken(partyId, slug)}`;

export type Pass = { name: string | null; face: number; place: number };
/** The pass a token names, while its person is in; null for a bad token or someone no longer in. */
export async function passOf(q: Q, slug: string, token: string): Promise<Pass | null> {
  if (!DEALS[slug]?.pass) return null;
  const [partyId, eventKey] = readSigned('deal-pass:', token) ?? [];
  if (typeof partyId !== 'string' || eventKey !== dealKey(slug)) return null;
  const party = await partyById(q, partyId);
  if (!party?.email || party.eventKey !== eventKey) return null;
  const [place, mine] = await Promise.all([placeOf(q, slug, party.email), mineOn(q, slug, party.email)]);
  // The same face the person sees on their own page.
  return place ? { name: party.name, face: mine?.face ?? faceOf(party.id), place } : null;
}
