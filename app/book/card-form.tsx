'use client';

import { useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { CheckoutElementsProvider, PaymentElement, useCheckoutElements } from '@stripe/react-stripe-js/checkout';
import { SeatsSmall, SeatsWord } from '@/components/loading/seats';
import { LOOK } from '../chip/pay-form';

// The card form inside the card sheet (app/book/card-sheet.tsx), in a file of its own so Stripe's code is fetched only
// when the sheet opens, never with the page.

type Started = { session: string; secret: string; account: string };

function CardForm({ go, saving, onSaved }: { /** The words on the button. */ go: string; /** Loopd is asking Stripe about the card. */ saving: boolean; onSaved: () => void }) {
  const state = useCheckoutElements();
  const [email, setEmail] = useState(''), [error, setError] = useState(''), [sending, setBusy] = useState(false), busy = sending || saving;
  if (state.type === 'loading') return <p className="ch-wait"><SeatsSmall line /></p>;
  if (state.type === 'error') return <p className="ch-wait" role="alert">{state.error.message}</p>;
  const { checkout } = state;
  // Someone who has given a card on this group's account before is known to Stripe by their email, and Stripe refuses a second one.
  const known = !!checkout.email;
  return <>
    <div className="ch-card"><PaymentElement options={{ layout: 'tabs', wallets: { applePay: 'never', googlePay: 'never', link: 'never' } }} /></div>
    <form className="ch-side" noValidate onSubmit={async event => {
      event.preventDefault();
      if (!known && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Type the email your receipt goes to.');
      setBusy(true); setError('');
      try {
        const result = await checkout.confirm(known ? { redirect: 'if_required' } : { email: email.trim(), redirect: 'if_required' });
        setBusy(false);
        if (result.type === 'error') setError(result.error.message); else onSaved();
      } catch (error) { console.error("book: saving a card", error); setBusy(false); setError('That did not go through. Check your connection and try again.'); }
    }}>
      {!known && <input className="ch-in" type="email" autoComplete="email" inputMode="email" placeholder="Email for your receipt" aria-label="Email for your receipt" maxLength={120} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />}
      <button className="ch-go" disabled={busy} aria-busy={busy}><SeatsWord on={busy} word="Saving" plate>{go}</SeatsWord></button>
      <p className="ch-err" role="alert">{error}</p>
    </form>
  </>;
}

/** Stripe, loaded for the group's own account when the sheet opens, round the card form. */
export default function BookCard({ stripeKey, started, go, saving, onSaved }: { stripeKey: string; started: Started; go: string; saving: boolean; onSaved: () => void }) {
  const account = started.account;
  const stripe = useMemo(() => loadStripe(stripeKey, { stripeAccount: account }), [stripeKey, account]);
  const options = useMemo(() => ({ clientSecret: started.secret, elementsOptions: { appearance: LOOK, fonts: [{ family: 'Archivo', src: `url(${window.location.origin}/fonts/Archivo.woff2)`, weight: '100 900' }] } }), [started]);
  return <CheckoutElementsProvider stripe={stripe} options={options}><CardForm go={go} saving={saving} onSaved={onSaved} /></CheckoutElementsProvider>;
}
