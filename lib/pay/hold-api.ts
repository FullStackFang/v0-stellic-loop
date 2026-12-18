import 'server-only';
import { stripeClient } from './api';

// What "pay only if it goes" asks of Stripe (openspec pay-if-it-goes, design D2), behind one small interface so the
// rules in lib/booking/hold.ts are tested without the network. Everything is on the group's own Stripe account, as
// Loopd Pay's other calls are. Run against the sandbox on 2026-12-17: saving a card, charging it later with its owner
// away, the same charge asked twice (one payment), a card refused later (a card error, status 402), and forgetting a card.

export type SavedCard = { /** Stripe says the person finished giving the card. */ done: boolean; customer: string | null; card: string | null; last4: string | null; metadata: Record<string, string> };
export type Charged = { paid: true; intent: string } | { paid: false; intent: string | null };
export type HoldApi = {
  /** A customer on the group's account for one person. */
  customer: (account: string, name: string) => Promise<string>;
  /** A checkout that saves a card and charges nothing, drawn in a sheet on Loopd. Answers its id and the secret the browser finishes it with. */
  saveSession: (input: { account: string; customer: string; returnUrl: string; metadata: Record<string, string> }) => Promise<{ id: string; secret: string }>;
  saved: (account: string, session: string) => Promise<SavedCard>;
  /** Charges a saved card with its owner away. `key` makes asking twice one payment. A card Stripe refuses answers `paid: false`; anything else throws. */
  charge: (input: { account: string; customer: string; card: string; cents: number; feeCents: number; name: string; key: string; metadata: Record<string, string> }) => Promise<Charged>;
  /** Removes a saved card. Removing one that is gone is no error. */
  forget: (account: string, card: string) => Promise<void>;
  refund: (account: string, intent: string) => Promise<void>;
};

const idOf = (value: string | { id: string } | null | undefined) => typeof value === 'string' ? value : value?.id ?? null;

export function holdApi(): HoldApi | null {
  const stripe = stripeClient();
  if (!stripe) return null;
  return {
    customer: async (account, name) => (await stripe.customers.create({ name: name.slice(0, 100) }, { stripeAccount: account })).id,
    saveSession: async ({ account, customer, returnUrl, metadata }) => {
      const session = await stripe.checkout.sessions.create({ mode: 'setup', ui_mode: 'elements', currency: 'usd', customer, return_url: returnUrl, allowed_payment_method_types: ['card'], metadata, setup_intent_data: { metadata } }, { stripeAccount: account });
      if (!session.client_secret) throw new Error('Stripe gave no checkout secret');
      return { id: session.id, secret: session.client_secret };
    },
    saved: async (account, id) => {
      const session = await stripe.checkout.sessions.retrieve(id, { expand: ['setup_intent.payment_method'] }, { stripeAccount: account });
      const setup = typeof session.setup_intent === 'object' ? session.setup_intent : null, method = setup && typeof setup.payment_method === 'object' ? setup.payment_method : null;
      return { done: session.status === 'complete' && setup?.status === 'succeeded', customer: idOf(session.customer), card: method?.id ?? null, last4: method?.card?.last4 ?? null, metadata: session.metadata ?? {} };
    },
    charge: async ({ account, customer, card, cents, feeCents, name, key, metadata }) => {
      try {
        const pay = await stripe.paymentIntents.create({ amount: cents, currency: 'usd', customer, payment_method: card, off_session: true, confirm: true, description: name.slice(0, 200), metadata,
          ...(feeCents > 0 ? { application_fee_amount: feeCents } : {}) }, { stripeAccount: account, idempotencyKey: key });
        return pay.status === 'succeeded' ? { paid: true, intent: pay.id } : { paid: false, intent: pay.id };
      } catch (error) {
        // The card was refused, or its bank wants its owner there: both are the card's answer, not a failure of ours.
        const refused = error as { type?: string; payment_intent?: { id?: string } };
        if (refused?.type === 'StripeCardError') return { paid: false, intent: refused.payment_intent?.id ?? null };
        throw error;
      }
    },
    forget: async (account, card) => {
      try { await stripe.paymentMethods.detach(card, {}, { stripeAccount: account }); } catch (error) {
        // Already removed, or never kept: there is nothing left to forget.
        if ((error as { type?: string })?.type !== 'StripeInvalidRequestError') throw error;
      }
    },
    refund: async (account, intent) => {
      const fee = (await stripe.paymentIntents.retrieve(intent, {}, { stripeAccount: account })).application_fee_amount;
      await stripe.refunds.create({ payment_intent: intent, ...(fee ? { refund_application_fee: true } : {}) }, { stripeAccount: account });
    },
  };
}
