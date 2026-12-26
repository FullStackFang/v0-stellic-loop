'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { farLabel, left, milesTo, moodOf, picks, planOf, type Answers, type Item, type Mood, type NightIn, type Plan, type Spot } from '@/lib/find/interview';
import type { Day } from '@/lib/find/tonight';

const STEPS = ['plan', 'where', 'mood', 'day'] as const;
type Step = typeof STEPS[number];
const PLANS: [Plan, string][] = [['date', 'Date night'], ['me', 'Just me']];
const MOODS: [Mood, string][] = [['music', 'Live music'], ['stage', 'A show'], ['laugh', 'A good laugh'], ['look', 'Something to look at'], ['film', 'A film'], ['people', 'Meet people']];
/** On your own the day counts too, not only the evening. */
const DAYS = (plan?: Plan | null): [Day, string][] => [['tonight', plan === 'date' ? 'Tonight' : 'Today'], ['tomorrow', 'Tomorrow']];
/** When it is on, as said to this person: on a date only the evening's times. */
const whenOf = (item: Item, plan?: Plan | null): [string, string] => [item.day === 'tomorrow' ? 'Tomorrow' : item.early && plan !== 'date' ? 'Today' : 'Tonight', plan === 'date' && item.evening || item.when];
const AREAS: [string, Spot][] = [['West Village', [40.7347, -74.0048]], ['Lower East Side', [40.717, -73.987]], ['Midtown', [40.7549, -73.984]], ['Upper West Side', [40.787, -73.9754]], ['Upper East Side', [40.7736, -73.9566]], ['Roosevelt Island', [40.7619, -73.95]], ['Williamsburg', [40.7147, -73.9566]], ['Astoria', [40.7644, -73.9235]]];
/** Home is kept in this browser only. */
const HOME = 'loopd-find-home';
const homeKept = (): Spot | null => { try { const at = JSON.parse(localStorage.getItem(HOME) ?? 'null'); return Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? at as Spot : null; } catch { return null; } };
const art = (night: NightIn) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 540" preserveAspectRatio="xMidYMid slice"><rect width="720" height="540" fill="${night.back}"/>${night.art}</svg>`)}`;

type Size = { w: number; h: number };
type Box = { x: number; y: number; w: number; h: number };
/** The wall holds this many at once; the rest come up as others fall. */
const WALL = { phone: 16, wide: 28 };
/** Where the n-th of `count` tiles goes. The question card is the same height at every question, so the wall never moves until the picks. */
export function place({ w, h }: Size, count: number, end: boolean): { card: number; at: (n: number) => Box } {
  const phone = w < 700, card = end ? phone ? 128 : 108 : phone ? 338 : w < 900 ? 300 : 256, gap = end ? phone ? 10 : 16 : phone ? 4 : 6, top = card + (phone ? 10 : 16), H = Math.max(120, h - top), all = Math.max(1, count);
  let cols = phone ? 1 : all;
  if (!end) { let best = 0; for (let c = 1; c <= (phone ? Math.min(4, all) : all); c++) { const r = Math.ceil(all / c), k = Math.min((w - gap * (c - 1)) / c / 230, (H - gap * (r - 1)) / r / 150); if (k > best) { best = k; cols = c; } } }
  const rows = Math.ceil(all / cols), tw = (w - gap * (cols - 1)) / cols, th = Math.min((H - gap * (rows - 1)) / rows, end ? phone ? 190 : 520 : tw * .8);
  return { card, at: n => ({ x: n % cols * (tw + gap), y: top + Math.floor(n / cols) * (th + gap), w: tw, h: th }) };
}

/** The bear asks one thing at a time; what does not fit falls off the wall; three are left. */
export function Interview({ items, nights }: { items: Item[]; nights: NightIn[] }) {
  const [a, setA] = useState<Answers>({}), [step, setStep] = useState<Step | 'end'>('plan'), [round, setRound] = useState(0);
  const [homing, setHoming] = useState(false), [home, setHome] = useState<Spot | null>(null), [note, setNote] = useState(''), [hint, setHint] = useState<Answers | null>(null), [open, setOpen] = useState<Item | NightIn | null>(null);
  const stage = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), asked = useRef(false), [size, setSize] = useState<Size>({ w: 1080, h: 600 });
  useLayoutEffect(() => {
    const el = stage.current!, read = () => { if (el.clientWidth) setSize({ w: el.clientWidth, h: el.clientHeight }); };
    read(); if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read); watch.observe(el); return () => watch.disconnect();
  }, []);
  // A new question is read out from its heading.
  useEffect(() => { if (asked.current) title.current?.focus({ preventScroll: true }); asked.current = true; }, [step, homing]);

  const end = step === 'end', chosen = picks(items, nights, a, round), on = end ? chosen.out : left(items, a), night = end ? chosen.night : null;
  const wall = end ? on : on.slice(0, size.w < 700 ? WALL.phone : WALL.wide), spots = place(size, wall.length + (night ? 1 : 0), end), dimmed = hint && new Set(left(items, hint).map(item => item.id));
  // Tiles that fall this turn go first; the rest wait for them, then glide.
  const falls = items.some(item => !on.includes(item));

  const go = (next: Answers, to: Step | 'end') => { setA(next); setStep(to); setRound(0); setNote(''); setHint(null); setHoming(false); };
  const answer = (part: Answers) => { const next = { ...a, ...part }; go(next, STEPS.find(each => !next[each]) ?? 'end'); };
  const back = (to: Step) => { const next = { ...a }; delete next[to]; if (to === 'where') setHome(homeKept()); go(next, to); };
  const choices = <T extends string>(list: [T, string][], part: (v: T, label: string) => Answers) => list.filter(([v, label]) => left(items, { ...a, ...part(v, label) }).length).map(([v, label]) => {
    const it = { ...a, ...part(v, label) };
    return <button key={v} className="cs-btn" onClick={() => answer(part(v, label))} onPointerEnter={event => { if (event.pointerType === 'mouse') setHint(it); }} onPointerLeave={() => setHint(null)}>{label}</button>;
  });
  const said = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const words = String(new FormData(event.currentTarget).get('words') ?? '').trim().slice(0, 60), label = `“${words}”`;
    if (!words) return;
    if (step === 'plan') { answer({ plan: { v: planOf(words), label } }); return; }
    const mood = { mood: { v: moodOf(words), words, label } };
    if (left(items, { ...a, ...mood }).length) answer(mood); else setNote(`Nothing like ${label} tonight or tomorrow. Try another.`);
  };
  const from = (at: Spot | null, label: string) => { if (homing && at) { try { localStorage.setItem(HOME, JSON.stringify(at)); } catch { /* Not kept: asked again next time. */ } setHome(at); answer({ where: { at, label: 'Near home' } }); } else answer({ where: { at, label } }); };
  const here = () => {
    if (!navigator.geolocation) { setNote('I can’t tell from here. Pick one.'); return; }
    setNote('Looking…');
    navigator.geolocation.getCurrentPosition(({ coords }) => from([coords.latitude, coords.longitude], 'Near me'), () => setNote('I can’t tell from here. Pick one.'), { timeout: 8000, maximumAge: 600000 });
  };

  const ASK: Record<Step, { h: string; p: string; eg?: string; body: ReactNode }> = {
    plan: { h: 'What are we planning for?', p: 'Pick one, or say it your way.', eg: 'Example: in town on my own', body: choices(PLANS, (v, label) => ({ plan: { v, label } })) },
    where: { h: homing ? 'Where’s home?' : 'Where will you be?', p: homing ? 'I’ll only ask once.' : 'I’ll keep it close.', body: <>
      {!homing && a.plan?.v !== 'date' && <button className="cs-btn go" onClick={here}>Where I am now</button>}
      {!homing && <button className={`cs-btn${a.plan?.v === 'date' ? ' go' : ''}`} onClick={() => { const kept = home ?? homeKept(); if (kept) answer({ where: { at: kept, label: 'Near home' } }); else { setNote(''); setHoming(true); } }}>Near home</button>}
      {(homing || a.plan?.v === 'date') && <button className={`cs-btn${homing ? ' go' : ''}`} onClick={here}>{homing ? 'I’m home now' : 'Where I am now'}</button>}
      {AREAS.map(([name, at]) => <button key={name} className="cs-btn" onClick={() => from(at, name)}>{name}</button>)}
      {!homing && <button className="cs-btn" onClick={() => from(null, 'Anywhere')}>Anywhere</button>}
      {!homing && home && <button className="cs-btn" onClick={() => setHoming(true)}>Change home</button>}</> },
    mood: { h: a.plan?.v === 'date' ? 'What sounds good, you two?' : 'What sounds good?', p: 'Pick one, or say it your way.', eg: 'Example: a jazz bar in the Village', body: choices(MOODS.filter(([v]) => v !== 'people' || a.plan?.v !== 'date'), (v, label) => ({ mood: { v, words: '', label } })) },
    day: { h: a.plan?.v === 'date' ? 'When’s date night?' : 'When are you free?', p: 'Soon is easier to say yes to.', body: choices(DAYS(a.plan?.v), (v, label) => ({ day: { v, label } })) },
  };
  const q = step === 'end' ? null : ASK[step], n = STEPS.filter(each => a[each]).length;
  const chips = STEPS.filter(each => a[each]).map(each => <button key={each} className="cs-btn fd-chip" onClick={() => back(each)} aria-label={`Change your answer: ${a[each]!.label}`}>{a[each]!.label}<svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>);

  const tile = (item: Item) => {
    const at = wall.indexOf(item), box = spots.at(Math.max(0, at)), far = farLabel(milesTo(a.where?.at, item)), [day, when] = whenOf(item, a.plan?.v);
    const style: CSSProperties & Record<`--${string}`, string> = at < 0 ? { '--x': `${size.w / 2}px`, '--y': `${size.h + 60}px` } : { '--x': `${box.x}px`, '--y': `${box.y}px`, width: box.w, height: box.h };
    return <Tile key={item.id} style={style} out={at < 0} end={end} dim={!!dimmed && at >= 0 && !dimmed.has(item.id)} when={end ? `${day}, ${when}` : `${day} ${when.split(/ or | to /)[0]}`} title={item.title} picture={item.picture}
      line={far ? `${item.place.split(',')[0]}, ${far}` : item.place} price={item.price ?? 'Price on its page'} onOpen={() => setOpen(item)}>
      <a className="cs-btn go" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`See details: ${item.title}`}>See details</a></Tile>;
  };
  const nightBox = spots.at(on.length);
  return <div className="fd-stage" ref={stage} data-end={end || undefined} data-falls={falls || undefined}>
    <section className="fd-card" style={{ height: spots.card }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={`${step}${homing}`} className="fd-bear" src="/animals/38.webp" alt="" />
      <div className="fd-ask" aria-live="polite">
        {q ? <><div className="fd-chips"><span className="fd-n">{n + 1} of 4</span>{chips}<button className="cs-btn fd-chip fd-skip" aria-label="Skip to my picks" onClick={() => go(a, 'end')}>Skip<span>to my picks</span></button></div>
          <h1 ref={title} tabIndex={-1}>{q.h}</h1><p>{note || q.p}</p>
          {q.eg && <form key={step} className="fd-say" onSubmit={said}><input name="words" aria-label={q.h} placeholder={q.eg} autoComplete="off" maxLength={60} /><button className="cs-btn go">Next</button></form>}
          <div className="fd-opts">{q.body}</div></>
          : <><h1 ref={title} tabIndex={-1}>{!on.length && !night ? 'Nothing fits that' : a.plan?.v === 'date' ? 'For date night' : 'These feel like you'}</h1>
            <div className="fd-chips">{chips}</div><div className="fd-after">{chosen.more && <button className="cs-btn go" onClick={() => setRound(round + 1)}>{a.plan?.v === 'date' ? 'Show others' : 'Three more'}</button>}<button className="cs-btn" onClick={() => go({}, 'plan')}>Start over</button></div></>}
      </div>
    </section>
    {items.map(tile)}
    {night && <Tile key={night.title} style={{ '--x': `${nightBox.x}px`, '--y': `${nightBox.y}px`, width: nightBox.w, height: nightBox.h } as CSSProperties} end isNew when="Night in" title={night.title} picture={art(night)} line="At home" price="Free" onOpen={() => setOpen(night)}>
      <button className="cs-btn go" onClick={() => setOpen(night)}>How it goes</button></Tile>}
    {open && <Panel of={open} plan={a.plan?.v} far={'steps' in open ? null : farLabel(milesTo(a.where?.at, open))} onClose={() => setOpen(null)} />}
  </div>;
}

function Tile({ style, out, end, dim, isNew, when, title, picture, line, price, onOpen, children }: { style: CSSProperties; out?: boolean; end: boolean; dim?: boolean; isNew?: boolean; when: string; title: string; picture: string | null; line: string; price: string; onOpen: () => void; children: ReactNode }) {
  // One that goes, goes from where it was.
  const [last, setLast] = useState(style);
  if (!out && JSON.stringify(last) !== JSON.stringify(style)) setLast(style);
  return <article className="fd-tile" style={out ? last : style} data-out={out || undefined} data-dim={dim || undefined} data-new={isNew || undefined} inert={out}>
    {/* The venue's own picture, from its own site. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <div className="fd-pic">{picture ? <img src={picture} alt="" referrerPolicy="no-referrer" draggable={false} /> : end && <span aria-hidden="true">{title}</span>}</div>
    <div className="fd-tx"><b>{when}</b><h2>{title}</h2>{end && !out && <><p>{line}</p><p>{price}</p>{children}</>}</div>
    {!end && <button className="fd-open" onClick={onOpen} aria-label={`Open ${title}, ${when}`} />}
  </article>;
}

/** One event, or how a night in goes: opened from the wall at any question, and closed back to it. */
function Panel({ of, plan, far, onClose }: { of: Item | NightIn; plan?: Plan | null; far: string | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), night = 'steps' in of ? of : null, item = 'steps' in of ? null : of, picture = night ? art(night) : item!.picture;
  useEffect(() => { box.current?.showModal(); }, []);
  return <dialog ref={box} className="fd-pop" aria-label={of.title} onClose={onClose} onClick={event => { if (event.target === box.current) box.current.close(); }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <div>{picture && <img src={picture} alt="" referrerPolicy="no-referrer" />}
      <b>{item ? whenOf(item, plan).join(', ') : 'Night in'}</b><h2>{of.title}</h2>
      {night ? <ol>{night.steps.map(each => <li key={each}>{each}</li>)}</ol> : <><p>{item!.place}{far && `, ${far}`}</p><p>{item!.price ?? 'Price on its page'}</p></>}
      <div className="fd-after">{item && <a className="cs-btn go" href={item.url} target="_blank" rel="noopener noreferrer">See details</a>}<button className="cs-btn" onClick={() => box.current?.close()}>Close</button></div></div>
  </dialog>;
}
