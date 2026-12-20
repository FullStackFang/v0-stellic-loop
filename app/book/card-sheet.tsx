'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
import dynamic from 'next/dynamic';
import { SeatsSmall, SeatsWord } from '@/components/loading/seats';
import { savedCardAction, startCardAction } from './actions';
import '../chip/chip.css';

// The sheet a card is given in (openspec pay-if-it-goes; public/demo/mockups-pay-if-it-goes.html). I'm in opens it;
// the words above the card form say what the card is for, and that is the person's agreement (design D3). The card
// form is Stripe's own, drawn on the group's Stripe account. Nothing is charged here unless the outing has gone already.

type Started = { session: string; secret: string; account: string };

// The card form, Stripe with it, is fetched only when the sheet opens (app/book/card-form.tsx); until then it waits as Stripe's own form does.
const BookCard = dynamic(() => import('./card-form'), { ssr: false, loading: () => <p className="ch-wait"><SeatsSmall line /></p> });

export function CardSheet({ id, stripeKey, open: words, title, promise, go, back }: { id: string; stripeKey: string; /** The words on the button that opens the sheet, and the amount on its plate. */ open: { word: string; plate: string };
  title: string; /** What the card is for: the amount, the number and the time. */ promise: React.ReactNode; go: string; /** A checkout the person has just come back from a bank's page with. */ back: string | null }) {
  const router = useRouter(), sheet = useRef<HTMLDialogElement>(null);
  const [started, setStarted] = useState<Started | null>(null), [error, setError] = useState(''), [asking, setAsking] = useState(false), [saving, setSaving] = useState(false), [, start] = useTransition();

  // Stripe took the card. Loopd asks Stripe itself before the page says so; a slow answer is tried once more.
  const saved = (session: string) => start(async () => {
    setSaving(true);
    let answer = await savedCardAction(id, session);
    if ('error' in answer) { await new Promise(done => setTimeout(done, 1500)); answer = await savedCardAction(id, session); }
    setSaving(false);
    if ('error' in answer) return setError(answer.error);
    sheet.current?.close(); router.replace(`/book/${id}`);
  });
  useEffect(() => { if (back) saved(back); // Back from a bank's own page.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the checkout the address names
  }, [back]);

  const open = () => {
    setError(''); setAsking(true);
    start(async () => {
      const answer = await startCardAction(id).finally(() => setAsking(false));
      if ('error' in answer) return setError(answer.error);
      setStarted(answer); sheet.current?.showModal();
    });
  };
  const shut = () => { sheet.current?.close(); setStarted(null); };

  return <div className="ch-here bk-card">
    <button type="button" className="ch-go bk-card-open" onClick={open} disabled={asking || saving} aria-busy={asking || saving}><SeatsWord on={asking || saving} word={words.word} plate>{words.word}<span className="ch-sum">{words.plate}</span></SeatsWord></button>
    <p className="ch-err" role="alert">{error}</p>
    <dialog className="ch-win bk-card-win" ref={sheet} aria-labelledby="bk-card-title" onCancel={event => { event.preventDefault(); shut(); }} onClick={event => { if (event.target === sheet.current) shut(); }}>
      <div className="ch-head"><h2 id="bk-card-title">{title}</h2>
        <button type="button" className="ch-x" aria-label="Close" onClick={shut}><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" /></svg></button></div>
      <p className="bk-card-say">{promise}</p>
      {started && <div className="ch-step" key={started.session}>
        <BookCard stripeKey={stripeKey} started={started} go={go} saving={saving} onSaved={() => saved(started.session)} />
      </div>}
    </dialog>
  </div>;
}

/** A press that gives money back or cannot be undone is pressed twice: the first press asks, the second does it. */
export function Sure({ word, sure }: { word: string; sure: string }) {
  const [armed, setArmed] = useState(false), { pending } = useFormStatus();
  // Two buttons with their own keys: were it one button changing type, the press that arms it would also submit.
  return armed ? <button key="sure" type="submit" className="cs-btn sm go" disabled={pending} aria-busy={pending} onBlur={() => setArmed(false)}>{sure}</button>
    : <button key="ask" type="button" className="cs-btn sm" onClick={() => setArmed(true)}>{word}</button>;
}
