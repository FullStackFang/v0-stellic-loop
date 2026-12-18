import { cardTotal, type CardTotal } from '../dues/fee';

// Loopd's share of a card charged for an outing (openspec pay-if-it-goes, design D11): one number, and nowhere else.
// Pricing is the founder's to set; change it here.

/** Loopd's share of an outing's card payment. Nothing, to start. */
export const BOOK_RATE = 0;

/** What one person's card payment comes to. The person is charged the price; the card fee comes out of what the group receives. */
export const bookTotal = (priceCents: number): CardTotal => cardTotal(priceCents, 'club', BOOK_RATE);
