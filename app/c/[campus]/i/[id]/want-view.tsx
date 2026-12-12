'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { WantPlan, dollars } from '@/components/campus/wants';
import type { IntentPage } from '@/lib/campus/intents';
import type { MyAct } from '@/lib/campus/agent-acts';
import { addWantPlanAction, joinWantAction, leaveWantAction, setTermsAction, type WantResult } from '../../../want-actions';
import { usePressWait } from '@/components/loading/press-wait';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The want page's body. `signIn` is set for a visitor who is signed out; they see the title and the count only. */
export function WantView({ page, campus, log, signIn, otherSchool }: { page: IntentPage; campus: string; log: MyAct[]; signIn: string | null; otherSchool: boolean }) {
  const [busy, start] = useTransition(), [message, setMessage] = useState(''), [copied, setCopied] = useState(false);
  usePressWait(busy);
  const run = (action: () => Promise<WantResult>, after?: () => void) => start(async () => { setMessage(''); const result = await action(); if (result.ok) after?.(); else if (result.signIn && signIn) location.assign(signIn); else setMessage(result.message); });
  const [terms, setTerms] = useState(page.terms), [fixing, setFixing] = useState<'min' | 'max' | null>(null);
  const [adding, setAdding] = useState(false), [plan, setPlan] = useState({ starts: '', place: '', cost: '' });
  // The server keeps only plans not started yet, and for a day one that started without enough people.
  const ahead = page.plans;
  const share = () => navigator.clipboard?.writeText(location.href).then(() => setCopied(true), () => setMessage('Copy the link from the address bar.'));
  const saveTerms = (next: NonNullable<IntentPage['terms']>) => { setTerms(next); run(() => setTermsAction(page.id, next)); };

  const head = <div className="cs-w-head"><span className="cs-w-st ink" style={{ justifySelf: 'start' }}>Want at {campus}</span><h2>{page.title}</h2>
    <div className="cs-w-foot">{page.tags.map(tag => <span key={tag} className="cs-w-tag">@{tag}</span>)}<span>{plural(page.count, 'person', 'people')} in</span><span className="cs-w-sp" />
      <button className="cs-w-pill sm" onClick={share}>{copied ? 'Copied' : 'Share'}</button>
      {signIn ? <Link className="cs-w-pill sm go" href={signIn}>Sign in to join</Link>
        : otherSchool ? null
        : page.mine ? <button className="cs-w-pill sm" disabled={busy} onClick={() => run(() => leaveWantAction(page.id))}>Leave</button>
        : <button className="cs-w-pill sm go" disabled={busy} onClick={() => run(() => joinWantAction(page.id))}>I’m in</button>}</div></div>;
  if (signIn || otherSchool) return <>{head}<p className="cs-w-alert">{otherSchool ? 'This want is at another school.' : 'Sign in with your school email to see its plans and join.'}</p></>;

  return <>
    {head}
    {message && <p className="cs-w-alert" role="alert">{message}</p>}
    {page.mine && terms && <div className="cs-w-box"><span className="cs-w-st">Your terms · only you see them</span>
      <div className="cs-w-terms">
        {page.asksFewest && <button className="cs-w-pill sm read" aria-pressed={fixing === 'min'} onClick={() => setFixing(was => was === 'min' ? null : 'min')}>With at least <b>{terms.minPeople}</b></button>}
        <button className="cs-w-pill sm read" aria-pressed={fixing === 'max'} onClick={() => setFixing(was => was === 'max' ? null : 'max')}>Up to <b>{dollars(terms.maxCents)}</b></button></div>
      {fixing === 'min' && <div className="cs-w-fix">With at least<span className="cs-w-sp" /><button className="cs-w-pill sq" aria-label="Fewer" disabled={busy || terms.minPeople <= 2} onClick={() => saveTerms({ ...terms, minPeople: terms.minPeople - 1 })}>−</button><b>{terms.minPeople}</b>
        <button className="cs-w-pill sq" aria-label="More" disabled={busy || terms.minPeople >= 50} onClick={() => saveTerms({ ...terms, minPeople: terms.minPeople + 1 })}>+</button><button className="cs-w-pill sm go" onClick={() => setFixing(null)}>Done</button></div>}
      {fixing === 'max' && <div className="cs-w-fix">Up to<span className="cs-w-sp" /><button className="cs-w-pill sq" aria-label="Less" disabled={busy || terms.maxCents === 0} onClick={() => saveTerms({ ...terms, maxCents: Math.max(0, (terms.maxCents ?? 2000) - 500) })}>−</button><b>{dollars(terms.maxCents)}</b>
        <button className="cs-w-pill sq" aria-label="More" disabled={busy} onClick={() => saveTerms({ ...terms, maxCents: (terms.maxCents ?? 0) + 500 })}>+</button><button className="cs-w-pill sm" disabled={busy} onClick={() => saveTerms({ ...terms, maxCents: null })}>Any</button><button className="cs-w-pill sm go" onClick={() => setFixing(null)}>Done</button></div>}
    </div>}

    <div className="cs-w-sect"><span className="cs-w-st">Plans ahead</span><span className="cs-w-sp" />
      {page.mine && <button className="cs-w-pill sm go" aria-expanded={adding} onClick={() => setAdding(was => !was)}>{adding ? 'Close' : '+ Plan'}</button>}</div>
    {adding && <form className="cs-w-box" onSubmit={event => { event.preventDefault(); run(() => addWantPlanAction(page.id, { starts: plan.starts, place: plan.place, costCents: plan.cost.trim() ? Math.round(Number(plan.cost.replace(/[$\s]/g, '')) * 100) : 0 }), () => { setAdding(false); setPlan({ starts: '', place: '', cost: '' }); }); }}>
      <span className="cs-w-st">A day, a time and a place</span>
      <div className="cs-w-add"><input type="datetime-local" required aria-label="Day and time" value={plan.starts} onChange={event => setPlan(was => ({ ...was, starts: event.target.value }))} />
        <input required maxLength={120} placeholder="Where you meet" aria-label="Where you meet" value={plan.place} onChange={event => setPlan(was => ({ ...was, place: event.target.value }))} />
        <input inputMode="decimal" placeholder="Free" aria-label="What it costs, in dollars" value={plan.cost} onChange={event => setPlan(was => ({ ...was, cost: event.target.value }))} />
        <button className="cs-w-pill go" disabled={busy}>Add</button></div>
      <p className="cs-w-muted">Everyone in the want is asked once. You count as “I can”.</p></form>}
    {ahead.length ? ahead.map(each => <WantPlan key={each.id} plan={each} />)
      : <div className="cs-w-box"><span className="cs-w-st">No plan yet</span><p className="cs-w-muted">{page.mine ? 'Add a day, a time and a place. It goes when enough people can at their terms.' : 'Join, and add a plan or wait for one.'}</p></div>}

    {page.mine && <div className="cs-w-box"><span className="cs-w-st">What Loopd did for you</span>
      {log.length ? <div className="cs-w-log">{log.map((act, at) => <div key={at} className={act.done ? '' : 'held'}><time>{act.at}</time><span><em>{act.lead}</em> {act.words}</span></div>)}</div>
        : <p className="cs-w-muted">Nothing yet. Loopd only puts you as going when your terms hold, and says so here.</p>}</div>}
  </>;
}
