import { cardTotal, type CardTotal } from '../dues/fee';

// Loopd's share of a gift (openspec chip-in, design D7): one number per kind, and nowhere else. Pricing is the
// founder's to set; change it here.

/** Loopd's share of a gift given once. */
export const CHIP_ONCE_RATE = 0;
/** Loopd's share of each month of a monthly gift. */
export const CHIP_MONTHLY_RATE = 0.03;
/** What Stripe takes for a payment that repeats, on top of the card fee. Check against Stripe's pricing before going live. */
export const BILLING_RATE = 0.007;

export type ChipKind = 'once' | 'monthly';
export const chipRate = (kind: ChipKind) => kind === 'monthly' ? CHIP_MONTHLY_RATE : CHIP_ONCE_RATE;

/** What a gift comes to. With `cover`, the giver's card is charged the smallest amount from which the group receives the whole gift. */
export const chipTotal = (giftCents: number, kind: ChipKind, cover: boolean): CardTotal =>
  cardTotal(giftCents, cover ? 'member' : 'club', chipRate(kind), kind === 'monthly' ? BILLING_RATE : 0);
