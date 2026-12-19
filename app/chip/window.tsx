'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { loadStripe } from '@stripe/stripe-js';
import { CheckoutElementsProvider, ExpressCheckoutElement, PaymentElement, useCheckoutElements } from '@stripe/react-stripe-js/checkout';
import { SeatsSmall, SeatsWord } from '@/components/loading/seats';
import { PayMark } from '@/components/campus/pay-mark';
import { giftPaid, startGift, type Gift } from './actions';

// The window a gift is given in (openspec chip-in, design D15; public/demo/mockups-chip-in.html). Three steps in one
// place: what to give, paying, and the thank-you. The card form is Stripe's own, drawn here on the group's Stripe
// account, so nobody leaves the page. It opens out of the Loopd Pay button and closes back into it.

type Scope = { orgId: string; loopId: string };
type Started = { session: string; secret: string; account: string };
type Thanks = { kind: 'once' | 'monthly'; giftCents: number; name: string; stopToken: string | null };
const money = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
const RANGE = 'Choose an amount from $1 to $500.';

// Stripe draws its fields in its own frame, which cannot read this page's colours: these are the same ones, written out.
export const LOOK = { theme: 'flat' as const, variables: { colorPrimary: '#17599f', colorBackground: '#eef1f4', colorText: '#0b2444', colorDanger: '#b3261e', fontFamily: 'Archivo, system-ui, sans-serif', fontSizeBase: '15px', borderRadius: '14px', spacingUnit: '4px' },
  rules: { '.Input': { boxShadow: 'none', border: 'none', padding: '14px 16px' }, '.Input:focus': { boxShadow: 'inset 0 0 0 2px #0b2444', backgroundColor: '#fdfdfb' }, '.Label': { fontWeight: '620', color: '#0b2444' } } };

// Apple Pay and Google Pay alone in the wallet row. Stripe's type asks for every field by name; unset ones keep its defaults.
const WALLETS = { buttonHeight: 48, buttonTheme: undefined, buttonType: undefined, layout: undefined, paymentMethodOrder: undefined, paymentMethods: { link: 'never' as const } };

/** The amount on a button, on a small plate with a mark: a heart for a gift given once, two arrows going round for a monthly one. The button's own label says it in words. */
function Sum({ monthly, children }: { monthly: boolean; children: React.ReactNode }) {
  return <span className="ch-sum" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{monthly
    ? <><path d="M15.6 8.2A6 6 0 0 0 4.9 6.6L3.6 8" /><path d="M3.4 4.6V8h3.4" /><path d="M4.4 11.8a6 6 0 0 0 10.7 1.6l1.3-1.4" /><path d="M16.6 15.4V12h-3.4" /></>
    : <path d="M10 16.2s-6-3.5-6-7.9A3.3 3.3 0 0 1 10 6.4a3.3 3.3 0 0 1 6 1.9c0 4.4-6 7.9-6 7.9Z" fill="currentColor" stroke="none" />}</svg>{children}</span>;
}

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

export function ChipWindow({ scope, path, group, presets, stripeKey, back }: { scope: Scope; /** This page's own path, for the way back from a bank's page. */ path: string; group: string; /** The three amounts offered, in cents. */ presets: number[]; stripeKey: string;
  /** Set when the giver has just come back from a bank's own page: the gift, or 'finishing' while Stripe has not said paid. */ back: Thanks | 'finishing' | null }) {
  const router = useRouter(), win = useRef<HTMLDialogElement>(null), opener = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<'give' | 'pay' | 'done'>(back ? 'done' : 'give');
  const [cents, setCents] = useState(presets[1] ?? presets[0] ?? 1000), [other, setOther] = useState(''), [monthly, setMonthly] = useState(false), [name, setName] = useState(''), [message, setMessage] = useState('');
  const [started, setStarted] = useState<Started | null>(null), [thanks, setThanks] = useState<Thanks | 'finishing' | null>(back), [error, setError] = useState(''), [copied, setCopied] = useState(false);
  // Each wait is its own: starting a gift (`asking`), and Loopd asking Stripe after the payment (`finishing`).
  const [, start] = useTransition(), [asking, setAsking] = useState(false), [finishing, setFinishing] = useState(false);
  const per = monthly ? ' a month' : '';

  // Stripe is loaded for the group's own account the first time a gift reaches the pay step.
  const account = started?.account;
  const stripe = useMemo(() => account ? loadStripe(stripeKey, { stripeAccount: account }) : null, [stripeKey, account]);
  const options = useMemo(() => started && ({ clientSecret: started.secret, elementsOptions: { appearance: LOOK, fonts: [{ family: 'Archivo', src: `url(${window.location.origin}/fonts/Archivo.woff2)`, weight: '100 900' }] } }), [started]);

  // The window grows out of the button and shrinks back into it where the browser can; elsewhere it just opens.
  const morph = (change: () => void) => { if (document.startViewTransition) document.startViewTransition(change); else change(); };
  const open = () => morph(() => { if (opener.current) opener.current.style.viewTransitionName = 'none'; win.current?.showModal(); });
  const shut = () => morph(() => { win.current?.close(); if (opener.current) opener.current.style.viewTransitionName = ''; });
  // Back from a bank's own page: the thank-you is already open.
  useEffect(() => { if (back && !win.current?.open) { if (opener.current) opener.current.style.viewTransitionName = 'none'; win.current?.showModal(); } }, [back]);

  const give = (kind: Gift['kind'], amount = cents) => {
    if (amount < 100 || amount > 50000) return setError(RANGE);
    setError(''); setAsking(true);
    start(async () => {
      const answer = await startGift(scope, path, { amount, kind, name, message }).finally(() => setAsking(false));
      if ('error' in answer) return setError(answer.error);
      setMonthly(kind === 'monthly'); setCents(amount); setStarted(answer); setStep('pay');
    });
  };
  // Stripe took the payment in the window. Loopd asks Stripe itself before it says thank you; a slow answer is tried once more.
  const paid = () => start(async () => {
    if (!started) return;
    setFinishing(true);
    let gift = await giftPaid(scope, path, started.session);
    if (!gift) { await new Promise(done => setTimeout(done, 1500)); gift = await giftPaid(scope, path, started.session); }
    setThanks(gift ?? 'finishing'); setStep('done'); setFinishing(false);
    // A gift Stripe has confirmed comes back with the page behind already drawn again. One it has not yet is asked for in the page's own time: the thank-you does not wait for it.
    if (!gift) setTimeout(() => router.refresh());
  });
  const again = () => { setStep('give'); setThanks(null); setStarted(null); setError(''); };
  const gift = thanks && thanks !== 'finishing' ? thanks : null;
  const stopLink = gift?.stopToken ? `${typeof window === 'undefined' ? '' : window.location.origin}/chip/stop/${gift.stopToken}` : null;

  return <>
    <button type="button" className="ch-open" ref={opener} onClick={() => { if (step === 'done') again(); open(); }}><PayMark />Loopd Pay</button>
    <dialog className="ch-win" ref={win} aria-labelledby="ch-title" onCancel={event => { event.preventDefault(); shut(); }} onClick={event => { if (event.target === win.current) shut(); }}>
      <div className="ch-head"><b className="ch-tile" aria-hidden="true">{group.trim().charAt(0).toUpperCase()}</b><h2 id="ch-title">Give to {group}</h2>
        <button type="button" className="ch-x" aria-label="Close" onClick={shut}><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" /></svg></button></div>

      {step === 'give' && <form className="ch-step" noValidate onSubmit={event => { event.preventDefault(); give(monthly ? 'monthly' : 'once'); }}>
        <div className="ch-amts">{presets.map(each => <button key={each} type="button" className="ch-amt" aria-pressed={!other && cents === each} onClick={() => { setOther(''); setCents(each); setError(''); }}>{money(each)}</button>)}
          <input className="ch-other" inputMode="decimal" placeholder="Other" aria-label="Another amount, $1 to $500" data-on={other ? '' : undefined} value={other} onChange={event => {
            const typed = event.target.value.replace(/[^0-9.]/g, ''), value = Math.round(parseFloat(typed) * 100);
            setOther(typed); setCents(typed && value >= 100 && value <= 50000 ? value : typed ? 0 : presets[1] ?? 1000); setError(typed && !(value >= 100 && value <= 50000) ? RANGE : '');
          }} /></div>
        <button type="button" className="ch-check" aria-pressed={monthly} onClick={() => setMonthly(!monthly)}>Make this monthly</button>
        <input className="ch-in ch-s3" placeholder="Your name" aria-label="Your name, optional" autoComplete="name" maxLength={40} value={name} onChange={event => setName(event.target.value)} />
        <input className="ch-in ch-s5" placeholder="Say something nice" aria-label="Your message, optional" maxLength={200} value={message} onChange={event => setMessage(event.target.value)} />
        <button className="ch-go ch-s4" disabled={asking} aria-busy={asking} aria-label={cents ? `Continue, ${money(cents)}${per || ' once'}` : 'Continue'}><SeatsWord on={asking} word="Continue" plate>Continue{cents > 0 && <Sum monthly={monthly}>{money(cents)}</Sum>}</SeatsWord></button>
        <p className="ch-err" role="alert">{error}</p>
      </form>}

      {step === 'pay' && started && options && <div className="ch-step" key={started.session}>
        <CheckoutElementsProvider stripe={stripe} options={options}><PayForm per={per} finishing={finishing} onPaid={paid} onBack={() => { setStep('give'); setStarted(null); }} /></CheckoutElementsProvider>
      </div>}

      {step === 'done' && <div className="ch-step ch-ty">
        {!gift ? <div><b>Finishing up</b><span>Your gift shows on the page in a moment. Your receipt is on its way.</span></div>
          : <div><b>{gift.name.trim() ? `Thank you, ${gift.name.trim().split(' ')[0]}!` : 'Thank you!'}</b>
              <span>{gift.kind === 'monthly' ? `${money(gift.giftCents)} a month to ${group}. The stop link ends it at any time.` : `${money(gift.giftCents)} is with ${group}. Your receipt is in your email.`}</span></div>}
        <button type="button" className="ch-back" onClick={shut}>Done</button>
        {stopLink ? <button type="button" className="ch-go" onClick={() => navigator.clipboard.writeText(stopLink).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy the stop link'}</button>
          : gift?.kind === 'once' && <button type="button" className="ch-go" disabled={asking} aria-label={`Make it ${money(gift.giftCents)} a month`} onClick={() => give('monthly', gift.giftCents)}><SeatsWord on={asking} word="Continue" plate>Make it monthly<Sum monthly>{money(gift.giftCents)}</Sum></SeatsWord></button>}
        <p className="ch-err" role="alert">{error}</p>
      </div>}
    </dialog>
  </>;
}
