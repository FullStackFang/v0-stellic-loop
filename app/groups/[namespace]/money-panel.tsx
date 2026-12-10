'use client';

import { useState } from 'react';
import type { PortalAction, PortalResult } from '@/components/emba/portal-types';
import { useRun } from '../use-run';

// A group's Money page (public/demo/mockups-group-suite.html, sections 1 and 2): what a member owes and how to pay,
// and for an owner or organizer the dues themselves and who has paid. Loopd Pay is dues by card through the group's own
// Stripe account (openspec group-dues, Part B): "Coming soon" where Stripe is not set up on this server.

type Scope = { orgId: string; loopId: string };
type Way = 'pay' | 'venmo' | 'manual';
/** soon: not on this server yet. none: the group has no Stripe account. setup: it has one that cannot take payments yet. ready: it can. */
export type PayShown = 'soon' | 'none' | 'setup' | 'ready';
export type DuesShown = { round: string; amount: string; covers: 'term' | 'year' | 'once'; feeOn: 'member' | 'club'; venmo: boolean; manual: boolean; pay: boolean };
export type Paying = { personId: string; name: string; face: string; state: 'none' | 'said' | 'paid'; way: Way | null; isYou: boolean };

const COVERS = { term: 'a term', year: 'a year', once: 'once' } as const;
const WAY = { pay: 'Loopd Pay', venmo: 'Venmo', manual: 'Zelle or cash' } as const;
export const Said = ({ result, otherwise }: { result: PortalResult; otherwise?: string }) => result.message || otherwise
  ? <p className="lp-mb-note" role={result.status === 'error' ? 'alert' : 'status'} data-warn={result.status === 'error' || undefined}>{result.message || otherwise}</p> : null;

/** What a member owes, the ways to pay it, and where their own payment stands. */
export function DuesCard({ scope, base, group, dues, mine, venmoLink, card, finishing, actions }: { scope: Scope; /** The group's own address, for the way back from Stripe. */ base: string; group: string; dues: DuesShown | null; mine: { state: 'none' | 'said' | 'paid'; way: Way | null }; venmoLink: string | null;
  /** What a card payment comes to, when the group takes cards: what the member is charged and what the group gets. */ card: { charge: string; gets: string } | null; /** Back from Stripe's checkout, and Stripe has not said "paid" yet. */ finishing: boolean; actions: { sent: PortalAction; card: PortalAction } }) {
  const { result, pending, run } = useRun();
  // Venmo cannot tell Loopd what happened there, so once its pill is pressed the card asks (design D3).
  const [asked, setAsked] = useState(false);
  if (!dues) return <section className="lp-mb-card" aria-labelledby="dues-title"><h2 id="dues-title">Dues</h2><p className="lp-mb-note">{group} has no dues.</p></section>;
  const none = !dues.venmo && !dues.manual && !card;
  return <section className="lp-mb-card" aria-labelledby="dues-title"><h2 id="dues-title">Dues for {dues.round}</h2>
    <b className="gs-big">{dues.amount}</b>
    <span className="gs-sub">{dues.covers === 'once' ? 'Paid once.' : `Covers ${COVERS[dues.covers]}.`} Goes to {group}.</span>
    {mine.state === 'paid' ? <div className="gs-row"><span>You have paid{mine.way ? `, by ${WAY[mine.way]}` : ''}.</span><b className="gs-pill">Paid</b></div>
      : mine.state === 'said' ? <div className="gs-row"><span>You said you sent it on Venmo. An organizer confirms it when it lands.</span><b className="gs-pill" data-is="wait">Sent</b></div>
      : finishing ? <div className="gs-row"><span>Finishing up. Your payment shows here in a moment: reload the page.</span><b className="gs-pill" data-is="wait">Paying</b></div>
      : asked ? <><div className="gs-row"><span>Sent on Venmo? Tell {group} you sent {dues.amount}.</span></div>
          <div className="gs-pay"><button type="button" className="go" disabled={pending} onClick={() => run(actions.sent, scope, 'Noted. An organizer confirms it when it lands.')}>I sent it</button>
            <button type="button" disabled={pending} onClick={() => setAsked(false)}>Not yet</button></div></>
      : <>{(card || (dues.venmo && venmoLink)) && <div className="gs-pay">
            {card && <button type="button" className="go" disabled={pending} onClick={() => run(actions.card, { ...scope, base })}>Pay {card.charge}</button>}
            {dues.venmo && venmoLink && <a href={venmoLink} target="_blank" rel="noreferrer" onClick={() => setAsked(true)}>Venmo {dues.amount}</a>}</div>}
          {card && <p className="lp-mb-note">By card, Apple Pay or Google Pay, on Stripe. {group} gets {card.gets}.</p>}
          {dues.manual && <p className="lp-mb-note">Paying by Zelle or cash? Give it to an organizer and they mark it here.</p>}
          {none && <p className="lp-mb-note">{group} has not said how to pay yet.</p>}</>}
    <Said result={result} otherwise={dues.venmo && mine.state === 'none' && !asked && !finishing ? 'Venmo is free. It opens with the amount filled in.' : undefined} />
  </section>;
}

/** An Off / On pair, as the join link has. */
export function Switch({ on, set, label, disabled }: { on: boolean; set: (next: boolean) => void; label: string; disabled: boolean }) {
  return <span className="lp-mb-seg" role="group" aria-label={label}>
    {([[false, 'Off'], [true, 'On']] as const).map(([value, word]) => <button key={word} type="button" aria-pressed={on === value} disabled={disabled} onClick={() => set(value)}>{word}</button>)}</span>;
}

/** The dues an owner or organizer sets: the amount, what it covers, the round's name, and the ways to be paid. */
export function SetDues({ scope, base, dues, venmoHandle, locked, pay, actions }: { scope: Scope; base: string; dues: DuesShown | null; venmoHandle: string | null; /** Someone has paid this round: the amount holds. */ locked: boolean; pay: PayShown; actions: { save: PortalAction; end: PortalAction; connect: PortalAction; setPay: PortalAction } }) {
  const { result, pending, run } = useRun();
  const [amount, setAmount] = useState(dues ? dues.amount.replace('$', '') : '10'), [covers, setCovers] = useState(dues?.covers ?? 'term'), [round, setRound] = useState(dues?.round ?? '');
  const [venmo, setVenmo] = useState(Boolean(dues?.venmo)), [handle, setHandle] = useState(venmoHandle ?? ''), [manual, setManual] = useState(dues?.manual ?? false), [ending, setEnding] = useState(false);
  return <section className="lp-mb-card" aria-labelledby="set-title"><h2 id="set-title">{dues ? 'What members pay' : 'Set dues'}</h2>
    <form onSubmit={event => { event.preventDefault(); run(actions.save, { ...scope, amount, covers, round, feeOn: dues?.feeOn ?? 'member', venmo: venmo ? handle : '', manual: String(manual) }, 'Saved.'); }}>
      <div className="gs-row"><span>Amount, in dollars</span>
        <input className="gs-amount" inputMode="decimal" required value={amount} onChange={event => setAmount(event.target.value)} aria-label="Amount in dollars" disabled={pending || locked} />
        <span className="lp-mb-seg" role="group" aria-label="What it covers">{(['term', 'year', 'once'] as const).map(each => <button key={each} type="button" aria-pressed={covers === each} disabled={pending} onClick={() => setCovers(each)}>{COVERS[each]}</button>)}</span></div>
      <div className="gs-row"><span>Name of the round</span><input className="lp-mb-field" required maxLength={40} value={round} onChange={event => setRound(event.target.value)} placeholder="Spring 2027" aria-label="Name of the round" disabled={pending} /></div>
      <div className="gs-way" data-on={(pay === 'ready' && dues?.pay) || undefined}><div><b>Loopd Pay</b><small>{pay === 'none' || pay === 'setup' ? 'Card, Apple Pay, Google Pay. Stripe pays out to your bank. Loopd takes 3%.' : 'Card, Apple Pay, Google Pay. Marks itself paid. Loopd takes 3%.'}</small></div>
        {pay === 'soon' ? <b className="gs-pill" data-is="soon">Coming soon</b>
          : pay !== 'ready' ? <button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.connect, { ...scope, base })}>{pay === 'none' ? 'Set up' : 'Finish setup'}</button>
          : dues ? <Switch on={dues.pay} set={on => run(actions.setPay, { ...scope, on: String(on) })} label="Loopd Pay" disabled={pending} />
          : <b className="gs-pill">Ready</b>}</div>
      <div className="gs-way" data-on={venmo || undefined}><div><b>Venmo</b><small>Free. Opens Venmo with the amount filled in. You confirm it.</small></div>
        {venmo && <input className="lp-mb-field" required maxLength={31} value={handle} onChange={event => setHandle(event.target.value)} placeholder="@your-venmo" aria-label="The group's Venmo handle" disabled={pending} />}
        <Switch on={venmo} set={setVenmo} label="Venmo" disabled={pending} /></div>
      <div className="gs-way" data-on={manual || undefined}><div><b>Zelle or cash</b><small>Free. You mark who has paid.</small></div><Switch on={manual} set={setManual} label="Zelle or cash" disabled={pending} /></div>
      <div className="gs-row"><span>{locked ? 'Someone has paid this round, so the amount holds.' : dues ? 'Members see a change at once.' : 'No dues until you save.'}</span>
        {dues && (ending
          ? <button type="button" className="lp-mb-quiet" data-armed disabled={pending} onBlur={() => setEnding(false)} onClick={() => { setEnding(false); run(actions.end, scope, 'The round is ended. Set dues again to start the next one.'); }}>End it: the list is kept</button>
          : <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => setEnding(true)}>End this round</button>)}
        <button className="lp-mb-go" disabled={pending}>{dues ? 'Save' : 'Set dues'}</button></div>
    </form>
    <Said result={result} />
  </section>;
}

/** Who has paid, for owners and organizers: confirm what a member says they sent, mark Zelle or cash, or take either back. */
export function PaidList({ scope, round, people, paid, total, reminder, actions }: { scope: Scope; round: string; people: Paying[]; paid: number; total: string; /** The words to paste in the group's chat: the amount and the link to pay. */ reminder: string; actions: { mark: PortalAction; undo: PortalAction; refund: PortalAction; /** Present when Loopd can send the reminder itself. */ remind?: PortalAction } }) {
  const { result, pending, run } = useRun();
  const said = (person: Paying) => person.state === 'paid' ? `Paid, ${WAY[person.way ?? 'manual']}` : person.state === 'said' ? 'Says sent on Venmo' : 'Not yet';
  const who = (person: Paying) => person.isYou ? 'You' : person.name;
  const [copied, setCopied] = useState(false);
  // A refund sends money back, so its pill is pressed twice.
  const [refunding, setRefunding] = useState<string | null>(null);
  const copy = () => navigator.clipboard.writeText(reminder).then(() => setCopied(true), () => setCopied(false));
  return <section className="lp-mb-card" aria-labelledby="paid-title"><h2 id="paid-title">Who has paid <span>{paid} of {people.length} · {total}</span></h2>
    <div className="gs-bar" role="img" aria-label={`${paid} of ${people.length} have paid for ${round}`}><i style={{ width: `${people.length ? Math.round(paid / people.length * 100) : 0}%` }} /></div>
    <div>{people.map(person => <div className="lp-mb-mini" key={person.personId}>{/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
      <img className="lp-mb-av pet" src={person.face} alt="" /><div><b>{who(person)}</b><span>{said(person)}</span></div>
      {person.state === 'said' && <button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.mark, { ...scope, personId: person.personId, way: 'venmo' }, `${who(person)} paid, by Venmo.`)}>Confirm</button>}
      {person.state === 'none' && <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.mark, { ...scope, personId: person.personId, way: 'manual' }, `${who(person)} marked paid.`)}>Mark paid</button>}
      {person.state !== 'none' && person.way !== 'pay' && <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => run(actions.undo, { ...scope, personId: person.personId }, `${who(person)} is back to not paid.`)}>{person.state === 'said' ? 'Did not arrive' : 'Undo'}</button>}
      {person.state === 'paid' && person.way === 'pay' && (refunding === person.personId
        ? <button type="button" className="lp-mb-quiet" data-armed disabled={pending} onBlur={() => setRefunding(null)} onClick={() => { setRefunding(null); run(actions.refund, { ...scope, personId: person.personId }); }}>Refund it all</button>
        : <button type="button" className="lp-mb-quiet" disabled={pending} onClick={() => setRefunding(person.personId)}>Refund</button>)}
    </div>)}</div>
    {paid < people.length && <div className="gs-row"><span>{copied ? 'Copied. Paste it in the group chat.' : actions.remind ? 'Remind sends each unpaid member one message.' : 'A reminder to paste in the group chat.'}</span><button type="button" className="lp-mb-quiet" onClick={copy}>{copied ? 'Copy again' : 'Copy a reminder'}</button>
      {actions.remind && <button type="button" className="lp-mb-go" disabled={pending} onClick={() => run(actions.remind!, scope)}>Remind</button>}</div>}
    <Said result={result} />
  </section>;
}
