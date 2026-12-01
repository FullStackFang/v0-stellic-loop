import { db } from '@/lib/db';
import { payApi, stripeClient } from '@/lib/pay/api';
import { refunded, settle } from '@/lib/pay/pay';

// What Stripe tells Loopd about payments on the groups' own Stripe accounts (openspec group-dues, design D9).
// Set up at Stripe as an endpoint for events on connected accounts, for checkout.session.completed,
// checkout.session.async_payment_succeeded and charge.refunded. Its signing secret is STRIPE_WEBHOOK_SECRET.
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
      if (intent) await refunded(db(), event.account, typeof intent === 'string' ? intent : intent.id);
    }
  } catch {
    // Stripe sends it again later.
    return new Response('Try again', { status: 503, headers });
  }
  return Response.json({ received: true }, { headers });
}
