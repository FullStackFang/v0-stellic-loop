// What a card payment comes to (openspec group-dues, design D8). Whole cents throughout.

/** Loopd's share of a card payment, taken on the amount charged. */
export const LOOPD_RATE = 0.03;
/** The card processor's published US rate: a share of the charge and a fixed fee. Check against Stripe's pricing before going live. */
export const CARD_RATE = 0.029;
export const CARD_FIXED_CENTS = 30;

const fees = (chargeCents: number) => Math.round(chargeCents * LOOPD_RATE) + Math.round(chargeCents * CARD_RATE) + CARD_FIXED_CENTS;

export type CardTotal = { /** What the member's card is charged. */ chargeCents: number; /** What the group receives. */ groupCents: number; /** Loopd's share. */ loopdCents: number; /** The card processor's fee. */ cardCents: number };

/**
 * With the fee on the member, the charge is the smallest whole-cent amount from which the group still receives the
 * full dues. With the fee on the club, the member is charged the dues and the group receives less.
 */
export function cardTotal(duesCents: number, feeOn: 'member' | 'club'): CardTotal {
  let chargeCents = duesCents;
  if (feeOn === 'member') {
    chargeCents = Math.ceil((duesCents + CARD_FIXED_CENTS) / (1 - LOOPD_RATE - CARD_RATE));
    // Rounding each fee to a cent can leave the first guess a cent out either way.
    while (chargeCents - fees(chargeCents) < duesCents) chargeCents += 1;
    while (chargeCents - 1 - fees(chargeCents - 1) >= duesCents) chargeCents -= 1;
  }
  const loopdCents = Math.round(chargeCents * LOOPD_RATE), cardCents = Math.round(chargeCents * CARD_RATE) + CARD_FIXED_CENTS;
  return { chargeCents, groupCents: chargeCents - loopdCents - cardCents, loopdCents, cardCents };
}
