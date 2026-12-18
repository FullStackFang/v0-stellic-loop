import { db } from '@/lib/db';
import { payApi, stripeClient } from '@/lib/pay/api';
import { refunded, settle } from '@/lib/pay/pay';
import { syncSub } from '@/lib/chip/settle';
import { bookRefunded } from '@/lib/booking/hold';

// What Stripe tells Loopd about payments on the groups' own Stripe accounts (openspec group-dues, design D9).
// Set up at Stripe as an endpoint for events on connected accounts, for checkout.session.completed,
// checkout.session.async_payment_succeeded and charge.refunded, and for monthly gifts (openspec chip-in, design D4)
// invoice.paid, invoice.payment_failed, customer.subscription.updated and customer.subscription.deleted. Its signing
// secret is STRIPE_WEBHOOK_SECRET.
// Nothing in the body is believed until the signature has been checked against the raw bytes, and even then a
// payment is marked only after Stripe is asked about that checkout directly (lib/pay/pay.ts, settle).
export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const stripe = stripeClient(), api = payApi(), secret = process.env.STRIPE_WEBHOOK_SECRET, signature = request.headers.get('stripe-signature');
  if (!stripe || !api || !secret) return new Response('Not set up', { status: 503, headers });
  if (!signature) return new Response('Unsigned', { status: 400, headers });
  let event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); } catch { return new Response('Bad signature', { status: 400, headers }); }
  // An event with no account is about Loopd's own Stripe account: nothing here is.
  if (!event.account) return Response.json({ received: true }, { headers });
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await settle(db(), api, event.account, event.data.object.id);
    else if (event.type === 'charge.refunded' && event.data.object.refunded) {
      const intent = event.data.object.payment_intent;
      // A refund may be of dues, a gift, or an outing's card payment (openspec pay-if-it-goes): each looks for its own.
      if (intent) { const id = typeof intent === 'string' ? intent : intent.id; await refunded(db(), event.account, id); await bookRefunded(db(), event.account, id); }
    } else if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
      // A month of a monthly gift. The first month is the checkout's own payment, so it is not counted again here.
      const invoice = event.data.object, sub = invoice.parent?.subscription_details?.subscription;
      if (sub) await syncSub(db(), api, event.account, typeof sub === 'string' ? sub : sub.id, event.type === 'invoice.paid' && invoice.billing_reason !== 'subscription_create' ? invoice.id : undefined);
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') await syncSub(db(), api, event.account, event.data.object.id);
  } catch {
    // Stripe sends it again later.
    return new Response('Try again', { status: 503, headers });
  }
  return Response.json({ received: true }, { headers });
}
