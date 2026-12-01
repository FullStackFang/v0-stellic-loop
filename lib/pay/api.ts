import 'server-only';
import Stripe from 'stripe';

// Everything Loopd Pay asks of Stripe (openspec group-dues, design D7), behind one small interface so the rules in
// lib/pay/pay.ts are tested without the network. Each call below was run against the test account on 2026-12-01.
// The group is a connected account (Accounts v2, full dashboard, Stripe collects fees and losses); a payment is a
// direct charge on that account, made on Stripe's hosted checkout, with Loopd's share as the application fee.

export type PaySession = { paid: boolean; /** The payment's own id at Stripe: what a refund names. */ intent: string | null; metadata: Record<string, string> };
export type PayApi = {
  /** Makes the group's Stripe account and answers its id. Stripe collects everything else on its own pages. */
  createAccount: (name: string) => Promise<string>;
  /** Whether Stripe says the account can take card payments now. */
  accountReady: (account: string) => Promise<boolean>;
  /** A one-use address on Stripe where the group's owner or organizer sets the account up. */
  onboardingLink: (account: string, returnUrl: string, refreshUrl: string) => Promise<string>;
  /** A hosted checkout on the group's account. `feeCents` is Loopd's share alone. */
  checkout: (input: { account: string; chargeCents: number; feeCents: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string> }) => Promise<string>;
  session: (account: string, id: string) => Promise<PaySession>;
  /** Gives the whole payment back from the group's balance, Loopd's share with it. */
  refund: (account: string, intent: string) => Promise<void>;
};

let client: Stripe | null = null;
/** Stripe, or null where no key is set: Loopd Pay then shows "Coming soon" (design D10). */
export function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return client ??= new Stripe(key);
}

export function payApi(): PayApi | null {
  const stripe = stripeClient();
  if (!stripe) return null;
  return {
    createAccount: async name => (await stripe.v2.core.accounts.create({
      display_name: name.slice(0, 100), dashboard: 'full', identity: { country: 'us' },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
      defaults: { currency: 'usd', responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' }, locales: ['en-US'] },
    })).id,
    accountReady: async account => (await stripe.v2.core.accounts.retrieve(account, { include: ['configuration.merchant'] })).configuration?.merchant?.capabilities?.card_payments?.status === 'active',
    onboardingLink: async (account, returnUrl, refreshUrl) => (await stripe.v2.core.accountLinks.create({ account,
      use_case: { type: 'account_onboarding', account_onboarding: { collection_options: { fields: 'eventually_due' }, return_url: returnUrl, refresh_url: refreshUrl } } })).url,
    checkout: async ({ account, chargeCents, feeCents, name, successUrl, cancelUrl, metadata }) => {
      const session = await stripe.checkout.sessions.create({ mode: 'payment',
        line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: chargeCents, product_data: { name } } }],
        payment_intent_data: { application_fee_amount: feeCents, metadata }, metadata, success_url: successUrl, cancel_url: cancelUrl }, { stripeAccount: account });
      if (!session.url) throw new Error('Stripe gave no checkout address');
      return session.url;
    },
    session: async (account, id) => {
      const session = await stripe.checkout.sessions.retrieve(id, {}, { stripeAccount: account });
      return { paid: session.payment_status === 'paid', intent: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null, metadata: session.metadata ?? {} };
    },
    refund: async (account, intent) => { await stripe.refunds.create({ payment_intent: intent, refund_application_fee: true }, { stripeAccount: account }); },
  };
}
