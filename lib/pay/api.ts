import 'server-only';
import Stripe from 'stripe';

// Everything Loopd Pay asks of Stripe (openspec group-dues, design D7), behind one small interface so the rules in
// lib/pay/pay.ts are tested without the network. Each call below was run against the test account on 2026-12-01.
// The group is a connected account (Accounts v2, full dashboard, Stripe collects fees and losses); a payment is a
// direct charge on that account, made on Stripe's hosted checkout, with Loopd's share as the application fee.

export type PaySession = { paid: boolean; /** The payment's own id at Stripe: what a refund names. */ intent: string | null; metadata: Record<string, string>;
  /** The subscription a monthly checkout started, and the email the payer gave Stripe (openspec chip-in). */ sub?: string | null; email?: string | null };
/** Where a monthly payment stands at Stripe: late is a month whose payment failed. */
export type SubState = 'active' | 'late' | 'ended';
export type PayApi = {
  /** Makes the group's Stripe account and answers its id. Stripe collects everything else on its own pages. */
  createAccount: (name: string) => Promise<string>;
  /** Whether Stripe says the account can take card payments now. */
  accountReady: (account: string) => Promise<boolean>;
  /** A one-use address on Stripe where the group's owner or organizer sets the account up. */
  onboardingLink: (account: string, returnUrl: string, refreshUrl: string) => Promise<string>;
  /** A hosted checkout on the group's account. `feeCents` is Loopd's share alone. With `monthly`, the charge repeats each month and Loopd's share is `monthly.feePercent` of each. */
  checkout: (input: { account: string; chargeCents: number; feeCents: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string>; monthly?: { feePercent: number } }) => Promise<string>;
  /** The same checkout, paid inside a window on Loopd and not on Stripe's page (openspec chip-in, design D15). By card alone (Apple Pay and Google Pay are cards), so the form stays a few fields. Answers the checkout's id and the secret the browser pays it with. `returnUrl` is where a bank's own page sends the person back. */
  windowCheckout: (input: { account: string; chargeCents: number; feeCents: number; name: string; returnUrl: string; metadata: Record<string, string>; monthly?: { feePercent: number } }) => Promise<{ id: string; secret: string }>;
  session: (account: string, id: string) => Promise<PaySession>;
  /** Gives the whole payment back from the group's balance, Loopd's share with it. */
  refund: (account: string, intent: string) => Promise<void>;
  /** Where a monthly payment stands now. */
  subscription: (account: string, sub: string) => Promise<SubState>;
  /** Ends a monthly payment now: nothing more is taken. */
  stopSubscription: (account: string, sub: string) => Promise<void>;
};

type Charge = { chargeCents: number; feeCents: number; name: string; metadata: Record<string, string>; monthly?: { feePercent: number } };
/** What a checkout charges, once or each month. Loopd's share is left out when it is nothing: Stripe then has no fee to take or give back. */
function charge({ chargeCents, feeCents, name, metadata, monthly }: Charge) {
  const price = { currency: 'usd', unit_amount: chargeCents, product_data: { name } };
  return monthly
    ? { mode: 'subscription' as const, line_items: [{ quantity: 1, price_data: { ...price, recurring: { interval: 'month' as const } } }],
        subscription_data: { ...(monthly.feePercent > 0 ? { application_fee_percent: monthly.feePercent } : {}), metadata }, metadata }
    : { mode: 'payment' as const, line_items: [{ quantity: 1, price_data: price }], payment_intent_data: { ...(feeCents > 0 ? { application_fee_amount: feeCents } : {}), metadata }, metadata };
}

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
    checkout: async ({ account, successUrl, cancelUrl, ...what }) => {
      const session = await stripe.checkout.sessions.create({ ...charge(what), success_url: successUrl, cancel_url: cancelUrl }, { stripeAccount: account });
      if (!session.url) throw new Error('Stripe gave no checkout address');
      return session.url;
    },
    windowCheckout: async ({ account, returnUrl, ...what }) => {
      const session = await stripe.checkout.sessions.create({ ...charge(what), ui_mode: 'elements', return_url: returnUrl, allowed_payment_method_types: ['card'] }, { stripeAccount: account });
      if (!session.client_secret) throw new Error('Stripe gave no checkout secret');
      return { id: session.id, secret: session.client_secret };
    },
    session: async (account, id) => {
      const session = await stripe.checkout.sessions.retrieve(id, {}, { stripeAccount: account });
      const id_ = (value: string | { id: string } | null | undefined) => typeof value === 'string' ? value : value?.id ?? null;
      let intent = id_(session.payment_intent);
      // A monthly checkout has no payment of its own: its first payment hangs off the invoice it made.
      const invoice = id_(session.invoice);
      if (!intent && invoice) {
        const paid = (await stripe.invoices.retrieve(invoice, { expand: ['payments'] }, { stripeAccount: account })).payments?.data.find(payment => payment.status === 'paid' && payment.payment.type === 'payment_intent');
        intent = id_(paid?.payment.payment_intent);
      }
      return { paid: session.payment_status === 'paid', intent, metadata: session.metadata ?? {}, sub: id_(session.subscription), email: session.customer_details?.email ?? null };
    },
    refund: async (account, intent) => {
      const fee = (await stripe.paymentIntents.retrieve(intent, {}, { stripeAccount: account })).application_fee_amount;
      await stripe.refunds.create({ payment_intent: intent, ...(fee ? { refund_application_fee: true } : {}) }, { stripeAccount: account });
    },
    subscription: async (account, sub) => {
      const status = (await stripe.subscriptions.retrieve(sub, {}, { stripeAccount: account })).status;
      return status === 'active' || status === 'trialing' ? 'active' : status === 'past_due' || status === 'unpaid' || status === 'incomplete' || status === 'paused' ? 'late' : 'ended';
    },
    stopSubscription: async (account, sub) => { await stripe.subscriptions.cancel(sub, {}, { stripeAccount: account }); },
  };
}
