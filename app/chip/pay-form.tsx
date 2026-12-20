'use client';

import { useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { CheckoutElementsProvider, ExpressCheckoutElement, PaymentElement, useCheckoutElements } from '@stripe/react-stripe-js/checkout';
import { SeatsSmall, SeatsWord } from '@/components/loading/seats';
import { Sum } from './window';

// The pay step of the gift window (app/chip/window.tsx), in a file of its own so Stripe's code is fetched only when a
// gift reaches it, never with the page. The card sheet of a booking (app/book/card-form.tsx) wears the same look.

type Started = { session: string; secret: string; account: string };

// Stripe draws its fields in its own frame, which cannot read this page's colours: these are the same ones, written out.
export const LOOK = { theme: 'flat' as const, variables: { colorPrimary: '#17599f', colorBackground: '#eef1f4', colorText: '#0b2444', colorDanger: '#b3261e', fontFamily: 'Archivo, system-ui, sans-serif', fontSizeBase: '15px', borderRadius: '14px', spacingUnit: '4px' },
  rules: { '.Input': { boxShadow: 'none', border: 'none', padding: '14px 16px' }, '.Input:focus': { boxShadow: 'inset 0 0 0 2px #0b2444', backgroundColor: '#fdfdfb' }, '.Label': { fontWeight: '620', color: '#0b2444' } } };

// Apple Pay and Google Pay alone in the wallet row. Stripe's type asks for every field by name; unset ones keep its defaults.
const WALLETS = { buttonHeight: 48, buttonTheme: undefined, buttonType: undefined, layout: undefined, paymentMethodOrder: undefined, paymentMethods: { link: 'never' as const } };

/** Stripe's card form, the wallets, the email for the receipt and Pay. */
function PayForm({ per, finishing, onPaid, onBack }: { /** " a month" on a monthly gift. */ per: string; /** Stripe took the payment and Loopd is asking it to be sure. */ finishing: boolean; onPaid: () => void; onBack: () => void }) {
  const state = useCheckoutElements();
  const [email, setEmail] = useState(''), [error, setError] = useState(''), [paying, setBusy] = useState(false), busy = paying || finishing;
  if (state.type === 'loading') return <p className="ch-wait"><SeatsSmall line /></p>;
  if (state.type === 'error') return <><p className="ch-wait" role="alert">{state.error.message}</p><button type="button" className="ch-back ch-s3" onClick={onBack}>Back</button></>;
  const { checkout } = state;
  const settle = (result: Awaited<ReturnType<typeof checkout.confirm>>) => { setBusy(false); if (result.type === 'error') setError(result.error.message); else onPaid(); };
  return <>
    <div className="ch-card"><PaymentElement options={{ layout: 'tabs', wallets: { applePay: 'never', googlePay: 'never', link: 'never' } }} /></div>
    <form className="ch-side" noValidate onSubmit={async event => {
      event.preventDefault();
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Type the email your receipt goes to.');
      setBusy(true); setError('');
      try { settle(await checkout.confirm({ email: email.trim(), redirect: 'if_required' })); } catch { setBusy(false); setError('That did not go through. Check your connection and try again.'); }
    }}>
      <ExpressCheckoutElement options={WALLETS} onConfirm={async event => { setBusy(true); setError(''); try { settle(await checkout.confirm({ expressCheckoutConfirmEvent: event, redirect: 'if_required' })); } catch { setBusy(false); setError('That did not go through. Check your connection and try again.'); } }} />
      <input className="ch-in" type="email" autoComplete="email" inputMode="email" placeholder="Email for your receipt" aria-label="Email for your receipt" maxLength={120} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      <div className="ch-row"><button type="button" className="ch-back" aria-label="Back" onClick={onBack} disabled={busy}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.5 3.5 5 8l4.5 4.5" /></svg></button>
        <button className="ch-go" disabled={busy} aria-busy={busy} aria-label={`Pay ${checkout.total.total.amount}${per || ' once'}`}><SeatsWord on={busy} word="Paying" plate>Pay<Sum monthly={!!per}>{checkout.total.total.amount}</Sum></SeatsWord></button></div>
      <p className="ch-err" role="alert">{error}</p>
    </form>
  </>;
}

/** Stripe, loaded for the group's own account when a gift first reaches the pay step, round the pay form. */
export default function ChipPay({ stripeKey, started, per, finishing, onPaid, onBack }: { stripeKey: string; started: Started; per: string; finishing: boolean; onPaid: () => void; onBack: () => void }) {
  const account = started.account;
  const stripe = useMemo(() => loadStripe(stripeKey, { stripeAccount: account }), [stripeKey, account]);
  const options = useMemo(() => ({ clientSecret: started.secret, elementsOptions: { appearance: LOOK, fonts: [{ family: 'Archivo', src: `url(${window.location.origin}/fonts/Archivo.woff2)`, weight: '100 900' }] } }), [started]);
  return <CheckoutElementsProvider stripe={stripe} options={options}><PayForm per={per} finishing={finishing} onPaid={onPaid} onBack={onBack} /></CheckoutElementsProvider>;
}
