'use client';

import '@/app/c/wants.css';
import Link from 'next/link';
import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import type { Ask, IntentRow, PlanView } from '@/lib/campus/intents';
import type { Fields } from '@/lib/campus/intent-reader';
import { againAction, answerPlanAction, joinWantAction, postWantAction, readWantAction, stayAction, type WantRead, type WantResult } from '@/app/c/want-actions';
import { usePressWait } from '@/components/loading/press-wait';

// Wants on screen (openspec conditional-intents; public/demo/mockups-conditional-intents.html): the asks above the list,
// the wants with "I'm in", and the "+" panel that reads one line back as pills before anything is posted.

export type WantsData = { slug: string; campus: string; rows: IntentRow[]; asks: Ask[]; group?: { orgId: string; loopId: string } | null };
type Group = WantsData['group'];

export const dollars = (cents: number | null) => cents === null ? 'any' : cents === 0 ? 'free' : `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const wantHref = (slug: string, id: string) => `/c/${slug}/i/${id}`;

/** Whether a want matches what was typed in the search: every word is in its title or one of its tags. */
export function matchesWant(row: Pick<IntentRow, 'title' | 'tags'>, typed: string): boolean {
  const words = typed.toLowerCase().replace(/[@#]/g, ' ').split(/\s+/).filter(Boolean);
  const hay = `${row.title} ${row.tags.join(' ')}`.toLowerCase();
  return words.every(word => hay.includes(word));
}

/** Runs a press, holding the buttons while it goes, and says what went wrong. A signed-out press goes to sign in. */
function usePress(signIn?: string) {
  const [busy, start] = useTransition(), [message, setMessage] = useState('');
  usePressWait(busy);
  const run = (action: () => Promise<WantResult>, after?: (result: WantResult & { ok: true }) => void) => start(async () => {
    setMessage('');
    const result = await action();
    if (result.ok) after?.(result); else if (result.signIn && signIn) location.assign(signIn); else setMessage(result.message);
  });
  return { busy, message, run };
}

/** One plan on a want: the day tile, where it is and what it costs, and the one line that says where the viewer stands. */
export function WantPlan({ plan, title, signIn }: { plan: PlanView; title?: string; signIn?: string }) {
  const { busy, message, run } = usePress(signIn), s = plan.standing;
  const [day, ...time] = plan.when.split(' ');
  const can = (yes: boolean, label: string, go = false) => <button className={`cs-w-pill sm ${go ? 'go' : ''}`} disabled={busy} onClick={() => run(() => answerPlanAction(plan.id, yes))}>{label}</button>;
  const sub = [title ? plan.place : null, plan.cost, plan.lapsed ? null : plan.on ? `It’s on · ${plan.going} going` : plan.going ? `${plan.going} going` : null].filter(Boolean).join(' · ');
  let line: React.ReactNode;
  if (plan.lapsed) line = <div className="cs-w-stand no"><span>Not enough this time</span></div>;
  else switch (s.kind) {
    case 'going': line = <div className="cs-w-stand go"><span>You’re going</span>{can(false, 'Can’t')}</div>; break;
    case 'fewer': line = <div className="cs-w-stand ask2"><span>Now {s.going} going; you said {s.said}</span>{can(false, 'Drop out')}<button className="cs-w-pill sm go" disabled={busy} onClick={() => run(() => stayAction(plan.id))}>Stay</button></div>; break;
    case 'waiting': line = <div className="cs-w-stand wait"><span>On for you with {plural(s.more, 'more', 'more')}</span>{can(false, 'Can’t')}</div>; break;
    case 'too_dear': line = <div className="cs-w-stand no"><span>It costs {plan.cost}; you said up to {dollars(s.said)}</span>{can(false, 'Can’t')}</div>; break;
    case 'cant': line = <div className="cs-w-stand no"><span>You said Can’t</span>{can(true, 'I can')}</div>; break;
    case 'unanswered': line = <div className="cs-w-stand"><span>You haven’t said</span>{can(false, 'Can’t')}{can(true, 'I can', true)}</div>; break;
    default: line = null;
  }
  return <div className={`cs-w-plan ${plan.lapsed ? 'dim' : plan.on ? 'lit' : ''}`}>
    <div className="cs-w-top"><span className={`cs-w-when ${plan.on && !plan.lapsed ? 'met' : ''}`}><small>{day}</small><b>{time.join(' ')}</b></span>
      <h4>{title ?? plan.place ?? 'Place to be said'}<small>{sub}</small></h4></div>
    {line}{message && <p className="cs-w-alert" role="alert">{message}</p>}
  </div>;
}

/** An ask above the list: "Can you?" on a plan the viewer has not answered, or "Same time next week?" after one that happened. */
function AskCard({ ask, slug }: { ask: Ask; slug: string }) {
  const { busy, message, run } = usePress(), [said, setSaid] = useState<'yes' | 'no' | null>(null);
  if (ask.kind === 'ask') return <div className="cs-w-box"><span className="cs-w-st">Can you?</span><WantPlan plan={ask.plan} title={ask.title} /></div>;
  return <div className="cs-w-box"><span className="cs-w-st">Same time next week?</span>
    <div className="cs-w-plan lit"><div className="cs-w-top"><span className="cs-w-when met"><small>{ask.plan.when.split(' ')[0]}</small><b>{ask.plan.when.split(' ').slice(1).join(' ')}</b></span>
      <h4>{ask.title}<small>{[ask.plan.place, ask.plan.cost, `${ask.plan.going} went`].filter(Boolean).join(' · ')}</small></h4></div>
      {said ? <div className={`cs-w-stand ${said === 'yes' ? 'wait' : 'no'}`}><span>{said === 'yes' ? 'You’re in again. It goes once enough can.' : 'Not this time. You’re still in the want.'}</span><Link className="cs-w-pill sm" href={wantHref(slug, ask.intentId)}>Open</Link></div>
        : <div className="cs-w-stand"><span>Same place, same time</span><button className="cs-w-pill sm" disabled={busy} onClick={() => run(() => againAction(ask.plan.id, false), () => setSaid('no'))}>Not this time</button>
          <button className="cs-w-pill sm go" disabled={busy} onClick={() => run(() => againAction(ask.plan.id, true), () => setSaid('yes'))}>I’m in again</button></div>}
    </div>{message && <p className="cs-w-alert" role="alert">{message}</p>}</div>;
}

/** One want on the list: how many are in, its title and tags, and "I'm in". The row opens its page. */
export function WantRow({ row, slug, signIn }: { row: IntentRow; slug: string; signIn?: string }) {
  // "I'm in" shows at once (`inNow`), while the press goes; if it does not go through, it falls back and says why.
  const { busy, message, run } = usePress(signIn), [kept, setIn] = useState(false), [inNow, show] = useOptimistic(kept), mine = row.mine || inNow;
  return <div className="cs-w-want"><span className="cs-w-count"><b>{row.count + (inNow && !row.mine ? 1 : 0)}</b><small>in</small></span>
    <Link className="t" href={wantHref(slug, row.id)} style={{ color: 'inherit', textDecoration: 'none' }}><h3>{row.title}</h3>
      <span className="cs-w-meta">{row.tags.map(tag => <span key={tag} className="cs-w-tag">@{tag}</span>)}{row.plansAhead ? plural(row.plansAhead, 'plan ahead', 'plans ahead') : 'No plan yet'}</span></Link>
    {mine ? <Link className="cs-w-pill sm on" href={wantHref(slug, row.id)}>You’re in</Link>
      : signIn ? <Link className="cs-w-pill sm go" href={signIn}>I’m in</Link>
      : <button className="cs-w-pill sm go" disabled={busy} onClick={() => run(() => { show(true); return joinWantAction(row.id); }, () => setIn(true))}>I’m in</button>}
    {message && <span className="cs-w-sr" role="alert">{message}</span>}
  </div>;
}

type FixKey = 'title' | 'when' | 'place' | 'cost' | 'min' | 'max';
/** The "+" panel: one line, read on a pause into pills the person can fix, the close want first, then Post. */
export function WantPanel({ slug, group = null, initial = '', onClose }: { slug: string; group?: Group; initial?: string; onClose?: () => void }) {
  const [line, setLine] = useState(initial), [read, setRead] = useState<(WantRead & { ok: true }) | null>(null), [fields, setFields] = useState<Fields | null>(null);
  const [fixing, setFixing] = useState<FixKey | null>(null), [posted, setPosted] = useState<{ id: string; joined: boolean } | null>(null);
  const [reading, startRead] = useTransition(), { busy, message, run } = usePress(), [readSaid, setReadSaid] = useState('');
  usePressWait(reading);
  const lastRead = useRef('');
  const readNow = (text: string) => {
    const said = text.trim();
    if (said.length < 3 || said === lastRead.current) return;
    lastRead.current = said;
    startRead(async () => { const got = await readWantAction(slug, said); if (got.ok) { setRead(got); setFields(got.fields); setFixing(null); setReadSaid(''); } else setReadSaid(got.message); });
  };
  // Read once the person stops typing for a moment, never on each key: each reading is kept for the trial's counts.
  useEffect(() => { const wait = setTimeout(() => readNow(line), 900); return () => clearTimeout(wait); });
  const set = (patch: Partial<Fields>) => setFields(was => was && { ...was, ...patch });
  const reset = () => { setLine(''); setRead(null); setFields(null); setPosted(null); setFixing(null); lastRead.current = ''; };

  if (posted) return <div className="cs-w-box"><span className="cs-w-st ink">{posted.joined ? 'You’re in' : 'Posted'}</span>
    <p className="cs-w-muted">You go only when enough people can at your terms. Nobody sees who posted it.</p>
    <div className="cs-w-sect"><Link className="cs-w-pill go" href={wantHref(slug, posted.id)}>Open it</Link><button className="cs-w-pill" onClick={reset}>Post another</button><span className="cs-w-sp" />{onClose && <button className="cs-w-pill" onClick={onClose}>Close</button>}</div></div>;

  const f = fields, pill = (key: FixKey, label: string, value: string, off = false) => <button key={key} className={`cs-w-pill sm read ${off ? 'off' : ''}`} aria-pressed={fixing === key} onClick={() => setFixing(was => was === key ? null : key)}>{label} <b>{value}</b></button>;
  const step = (key: 'minPeople' | 'maxCents' | 'costCents', by: number, low: number, high: number, start: number) => {
    const now = f?.[key] ?? null, next = Math.max(low, Math.min(high, (now ?? start) + by));
    set({ [key]: next } as Partial<Fields>);
  };
  const fixer = () => {
    if (!f || !fixing) return null;
    const done = <button className="cs-w-pill sm go" onClick={() => setFixing(null)}>Done</button>;
    switch (fixing) {
      case 'title': return <div className="cs-w-fix">What<input value={f.title} maxLength={200} onChange={event => set({ title: event.target.value })} aria-label="What it is" />{done}</div>;
      case 'place': return <div className="cs-w-fix">Where<input value={f.place ?? ''} maxLength={120} placeholder="Southpoint Park" onChange={event => set({ place: event.target.value || null })} aria-label="Where you meet" />{done}</div>;
      case 'when': return <div className="cs-w-fix">When<input type="datetime-local" value={f.day && f.time ? `${f.day}T${f.time}` : ''} onChange={event => { const [day, time] = event.target.value.split('T'); set({ day: day || null, time: time || null }); }} aria-label="Day and time" />
        <button className="cs-w-pill sm" onClick={() => set({ day: null, time: null })}>Any day</button>{done}</div>;
      case 'cost': return <div className="cs-w-fix">It costs<span className="cs-w-sp" /><button className="cs-w-pill sq" aria-label="Less" onClick={() => step('costCents', -100, 0, 1000000, 0)}>−</button><b>{dollars(f.costCents ?? 0)}</b><button className="cs-w-pill sq" aria-label="More" onClick={() => step('costCents', 100, 0, 1000000, 0)}>+</button>{done}</div>;
      case 'min': return <div className="cs-w-fix">With at least<span className="cs-w-sp" /><button className="cs-w-pill sq" aria-label="Fewer" onClick={() => step('minPeople', -1, 2, 50, 2)}>−</button><b>{f.minPeople ?? 2}</b><button className="cs-w-pill sq" aria-label="More" onClick={() => step('minPeople', 1, 2, 50, 2)}>+</button>{done}</div>;
      case 'max': return <div className="cs-w-fix">Up to<span className="cs-w-sp" /><button className="cs-w-pill sq" aria-label="Less" onClick={() => step('maxCents', -500, 0, 1000000, 2000)}>−</button><b>{dollars(f.maxCents)}</b><button className="cs-w-pill sq" aria-label="More" onClick={() => step('maxCents', 500, 0, 1000000, 0)}>+</button>
        <button className="cs-w-pill sm" onClick={() => set({ maxCents: null })}>Any</button>{done}</div>;
    }
  };
  const when = f?.day && f.time ? new Date(`${f.day}T${f.time}`).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', '') : 'any day';
  const post = () => f && run(() => postWantAction(slug, read?.reading ?? null, f, group), result => setPosted({ id: result.id!, joined: false }));
  const join = (id: string) => run(() => joinWantAction(id, { minPeople: f?.minPeople ?? null, maxCents: f?.maxCents ?? null }), () => setPosted({ id, joined: true }));

  return <div className="cs-w-box"><span className="cs-w-st">What do you want to do?</span>
    <form className="cs-w-sect" onSubmit={event => { event.preventDefault(); lastRead.current = ''; readNow(line); }}>
      <input className="cs-w-line" value={line} maxLength={400} autoFocus placeholder="Run the island before class, if at least 5 come" aria-label="What you want to do" onChange={event => setLine(event.target.value)} /></form>
    {read?.close && <div className="cs-w-close"><div>{read.close.title}<small>{[...read.close.tags.map(tag => `@${tag}`), `${read.close.count} in`, 'close to what you typed'].join(' · ')}</small></div>
      <button className="cs-w-pill sm go" disabled={busy} onClick={() => join(read.close!.id)}>I’m in</button></div>}
    {f && <div className="cs-w-pills">
      {pill('title', 'What', f.title || '…', !f.title)}
      {f.tags.map(tag => <span key={tag} className="cs-w-tag" style={{ height: 28 }}>@{tag}</span>)}
      {pill('when', 'When', when, !f.day)}
      {pill('place', 'Where', f.place ?? 'any place', !f.place)}
      {f.day && pill('cost', 'Costs', dollars(f.costCents ?? 0))}
      {pill('min', 'With at least', String(f.minPeople ?? 2), f.minPeople === null)}
      {pill('max', 'Up to', dollars(f.maxCents), f.maxCents === null)}
    </div>}
    {fixer()}
    {(readSaid || message) && <p className="cs-w-alert" role="alert">{readSaid || message}</p>}
    <div className="cs-w-by">{!f ? (reading ? 'Reading…' : 'Keep typing, then the pills come up.') : <>{read?.byModel && <span className="cs-w-st">Read by a model</span>}Only you see your terms.</>}
      <span className="cs-w-sp" />{onClose && <button className="cs-w-pill" onClick={onClose}>Close</button>}
      <button className="cs-w-pill go" disabled={!f || !f.title.trim() || busy || reading} onClick={post}>Post</button></div>
  </div>;
}

/** The asks, above a campus page's list: what the viewer is asked to answer on the wants they are in. */
export function WantAsks({ data }: { data: WantsData }) {
  if (!data.asks.length) return null;
  return <section className="cs-w cs-w-asks" aria-label="Asked of you">{data.asks.map(ask => <AskCard key={`${ask.kind} ${ask.plan.id}`} ask={ask} slug={data.slug} />)}</section>;
}

/** The wants of a campus page, or of a group's Team page, with "+ Want", filtered by what was typed in the search. */
export function Wants({ data, typed = '', signIn }: { data: WantsData; typed?: string; signIn?: string }) {
  const [open, setOpen] = useState(false);
  const rows = typed.trim() ? data.rows.filter(row => matchesWant(row, typed)) : data.rows;
  if (typed.trim() && !rows.length && !open) return null;
  return <section className="cs-w cs-w-list" aria-label={`Wants at ${data.campus}`}>
    <div className="cs-w-sect"><span className="cs-w-st">{typed.trim() ? `Wants for “${typed.trim()}”` : `Wants ${data.group ? 'in' : 'at'} ${data.campus}`}</span><span className="cs-w-sp" />
      {signIn ? <Link className="cs-w-pill sm go" href={signIn}>+ Want</Link> : <button className="cs-w-pill sm go" aria-expanded={open} onClick={() => setOpen(was => !was)}>{open ? 'Close' : '+ Want'}</button>}</div>
    {open && <WantPanel slug={data.slug} group={data.group} initial={typed.trim()} onClose={() => setOpen(false)} />}
    <div className="cs-w-grid">
      {rows.map(row => <WantRow key={row.id} row={row} slug={data.slug} signIn={signIn} />)}
      {!rows.length && !open && <button className="cs-w-want new" onClick={() => signIn ? location.assign(signIn) : setOpen(true)}><span className="cs-w-count"><b>+</b><small>new</small></span>
        <span className="t" style={{ textAlign: 'left' }}><h3>What do you want to do?</h3><span className="cs-w-meta">Say it in one line. It goes when enough people can.</span></span></button>}
    </div>
  </section>;
}
