'use client';

import Link from 'next/link';
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { inkBlot } from '@/lib/campus/ink-blot';
import type { GameDeck, GamePerson } from '@/lib/people/close-game';
import { pairOf } from '@/lib/people/pair-key';
import './game.css';

// Who's close, the phone game (people-graph D20), ported from public/demo/mockups-close-game.html and drawn on the Puzzle
// box board (openspec club-games-nyt D4). Each round asks in one of four ways, picked at random and never the same way
// twice running: A pick the closest (pick a tile, then Submit), B swipe the pair, C who's closer, D sort the crowd. Close
// (3) and Hang out (2) save as they are given; every other answer saves nothing and only keeps the pair from being asked
// again in this visit.

type P = GamePerson;
type Way = 'A' | 'B' | 'C' | 'D';
type Lv = 2 | 3 | null;
type Zone = 'c' | 'h' | 'd';
type Rec = { a: P; bs: P[]; lv: Lv; label: string };
type Q =
  | { way: 'A'; top: P; opts: P[]; from: P | null }
  | { way: 'B'; cur: [P, P]; next: [P, P] | null }
  | { way: 'C'; who: P; l: P; r: P; champ: string | null }
  | { way: 'D'; who: P; queue: P[]; i: number; zones: Record<Zone, P[]> };
type Round = { q: Q; n: number; len: number; recs: Rec[]; ties: number; startPct: number; over: boolean };
type Ctx = { deck: GameDeck; asked: Set<string>; rnd: () => number };

/** How much of the map is filled, to a tenth while it is under 10%, so the first answers show. */
const mapPct = (n: number, of: number) => { const v = of ? Math.min(100, n / of * 100) : 100; return v < 10 ? Math.round(v * 10) / 10 : Math.round(v); };
const WAYS: Way[] = ['A', 'B', 'C', 'D'];
const LEN = 8;

/** A run of numbers from 0 to 1, the same for the same seed. The seed is made in the browser, so each visit starts differently;
    the server draws only the frame (useSyncExternalStore below), and the first round appears once the page is live. */
const SEED = typeof window === 'undefined' ? '' : String(Math.random());
const still = () => () => {};
function runFrom(seed: string) {
  let h = [...seed].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const shuffle = <T,>(xs: T[], rnd: () => number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** People not yet asked about with p, in a random order. */
const freshFor = (c: Ctx, p: P, n: number, not: P[] = []) =>
  shuffle(c.deck.people.filter(x => x.id !== p.id && !not.some(y => y.id === x.id) && !c.asked.has(pairOf(p.id, x.id))), c.rnd).slice(0, n);
/** Someone with at least n people left to ask about: always the player in member mode. */
function subjectWith(c: Ctx, n: number): P | null {
  const pool = c.deck.me ? [c.deck.me] : shuffle(c.deck.people, c.rnd);
  return pool.find(p => c.deck.people.filter(x => x.id !== p.id && !c.asked.has(pairOf(p.id, x.id))).length >= n) ?? null;
}
function askA(c: Ctx, top?: P | null, from: P | null = null): Q | null {
  const who = top && freshFor(c, top, 1).length ? top : subjectWith(c, 1);
  return who ? { way: 'A', top: who, opts: freshFor(c, who, 4), from: who === top ? from : null } : null;
}
function pairB(c: Ctx, not?: [P, P]): [P, P] | null {
  const ctx = not ? { ...c, asked: new Set([...c.asked, pairOf(not[0].id, not[1].id)]) } : c;
  const a = subjectWith(ctx, 1); return a ? [a, freshFor(ctx, a, 1)[0]] : null;
}
function askB(c: Ctx): Q | null { const cur = pairB(c); return cur ? { way: 'B', cur, next: pairB(c, cur) } : null; }
function askC(c: Ctx, who?: P): Q | null {
  const s = who && freshFor(c, who, 2).length === 2 ? who : subjectWith(c, 2); if (!s) return null;
  const [l, r] = freshFor(c, s, 2); return { way: 'C', who: s, l, r, champ: null };
}
function askD(c: Ctx): Q | null {
  const who = subjectWith(c, 6) ?? subjectWith(c, 1);
  return who ? { way: 'D', who, queue: freshFor(c, who, 6), i: 0, zones: { c: [], h: [], d: [] } } : null;
}
const ASK: Record<Way, (c: Ctx) => Q | null> = { A: askA, B: askB, C: askC, D: askD };

/** A new round in a way picked at random, other than the last one when another way still has questions. */
function newRound(c: Ctx, last: Way | null, pct: number): Round | null {
  const order = [...shuffle(WAYS.filter(w => w !== last), c.rnd), ...last ? [last] : []];
  for (const way of order) {
    const q = ASK[way](c);
    if (q) return { q, n: 0, len: q.way === 'D' ? q.queue.length : LEN, recs: [], ties: 0, startPct: pct, over: false };
  }
  return null;
}

/** A face: the directory photo as a round photo, or an animal on its own ink blot. Photos try again once. */
function Face({ p, size }: { p: P; size: 'xl' | 'lg' | 'md' | 'sm' | 'xs' }) {
  const [src, setSrc] = useState(p.face), [tried, setTried] = useState(false);
  if (p.face.startsWith('/animals/')) {
    const b = inkBlot(`${p.id}|${p.face}`), dots = (ds: readonly (readonly [number, number, number])[]) => ds.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />);
    return <svg className={`cg-face cg-${size}`} viewBox="-84 -84 168 168" aria-hidden="true">
      <g className="cg-school"><path d={b.school} />{dots(b.schoolDrops)}</g><path className="cg-seep" fillRule="evenodd" d={b.seep} />
      <g className="cg-dark"><path fillRule="evenodd" d={b.dark} />{dots(b.darkDrops)}</g>
      <image href={p.face} x="-52" y="-52" width="104" height="104" />
    </svg>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={`cg-face cg-${size}`}><img src={src} alt="" draggable={false}
    onError={() => { if (!tried) { setTried(true); setTimeout(() => setSrc(`${p.face}?again=1`), 400); } }} /></span>;
}

/** Something that can be dragged and flung: the move and the release are handed back as offsets and speeds. */
function Fling({ className, children, onMove, onRelease }: { className: string; children: React.ReactNode; onMove: (el: HTMLElement, dx: number, dy: number) => void; onRelease: (el: HTMLElement, dx: number, dy: number, vx: number, vy: number) => void }) {
  const drag = useRef<{ x: number; y: number; pts: [number, number, number][] } | null>(null);
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d) return; drag.current = null; e.currentTarget.classList.remove('cg-held');
    const [x0, y0, t0] = d.pts[0], [x1, y1, t1] = d.pts[d.pts.length - 1], dt = Math.max(16, t1 - t0);
    onRelease(e.currentTarget, x1, y1, (x1 - x0) / dt, (y1 - y0) / dt);
  };
  return <div className={className}
    onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, pts: [[0, 0, e.timeStamp]] }; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('cg-held'); e.currentTarget.style.transition = 'none'; }}
    onPointerMove={e => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.pts.push([dx, dy, e.timeStamp]); if (d.pts.length > 6) d.pts.shift(); onMove(e.currentTarget, dx, dy); }}
    onPointerUp={up} onPointerCancel={up}>{children}</div>;
}

/** The game's box, found from any element in it. While an answer shows, it is marked waiting and presses do nothing. */
const boxOf = (el: Element) => el.closest<HTMLElement>('.cg')!;
const waiting = (box: HTMLElement) => box.dataset.wait === '1';
function wait(box: HTMLElement, ms: number, then: () => void) { box.dataset.wait = '1'; setTimeout(() => { delete box.dataset.wait; then(); }, ms); }

const ARROW = { l: 'M13 8H3M7 4L3 8l4 4', r: 'M3 8h10M9 4l4 4-4 4', u: 'M8 13V3M4 7l4-4 4 4' };
const Arrow = ({ d }: { d: keyof typeof ARROW }) => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ARROW[d]} /></svg>;
const Tag = ({ rec }: { rec: Rec }) => <span className={`cg-lv cg-lv${rec.lv ?? 0}`}>{rec.label}</span>;

/**
 * `onRound` is told when a round is played through (a club's games count it as Who's close played today); `back`, when
 * given, is where "Back to Today" leads from the end of a round.
 */
export function CloseGame({ deck, save, onRound, back }: { deck: GameDeck; save: (a: string, b: string, level: number) => Promise<void>; onRound?: () => Promise<void>; back?: string }) {
  const seed = useSyncExternalStore(still, () => SEED, () => '');
  const rnd = useMemo(() => runFrom(seed), [seed]);
  const [known, setKnown] = useState(() => new Set(deck.known));
  const [skip, setSkip] = useState(() => new Set<string>());
  const pctOf = (k: Set<string>) => mapPct(k.size, deck.possible);
  const playable = deck.mode === 'member' ? !!deck.me && deck.people.length > 0 : deck.people.length >= 2;
  const first = useMemo(() => seed && playable ? newRound({ deck, asked: new Set(deck.known), rnd }, null, mapPct(deck.known.length, deck.possible)) : null, [seed, playable, deck, rnd]);
  const [played, setPlayed] = useState<Round | null | undefined>(undefined);
  const round = played === undefined ? first : played;
  const setRound = (to: (r: Round | null) => Round | null) => setPlayed(r => to(r === undefined ? first : r));
  const [failed, setFailed] = useState(false);
  const [fx, setFx] = useState<{ pick?: string; out?: string[] }>({});
  const me = deck.me;
  const W = (p: P) => p.id === me?.id ? 'You' : p.first;
  const w = (p: P) => p.id === me?.id ? 'you' : p.first;
  const isAre = (p: P) => p.id === me?.id ? 'are' : 'is';
  const shared = (a: P, b: P) => a.groups.filter(g => b.groups.includes(g)).map(g => deck.groups[g]);
  const pct = pctOf(known);

  /** One answer: saves Close or Hang out at once (taken back off the map if the save fails), then the next question. */
  function answer(box: HTMLElement, a: P, bs: P[], lv: Lv, label: string, next: (c: Ctx) => Q | null) {
    if (!round) return;
    const keys = bs.map(b => pairOf(a.id, b.id)), c: Ctx = { deck, asked: new Set([...known, ...skip, ...keys]), rnd };
    if (lv) {
      setKnown(k => new Set([...k, ...keys]));
      bs.forEach((b, i) => save(a.id, b.id, lv).catch(() => { setFailed(true); setKnown(k => { const n = new Set(k); n.delete(keys[i]); return n; }); }));
    } else setSkip(s => new Set([...s, ...keys]));
    const n = round.n + 1, q = n < round.len ? next(c) : null;
    setFailed(false); setFx({});
    setRound(r => r && { ...r, n, recs: [...r.recs, { a, bs, lv, label }], ties: r.ties + (lv ? bs.length : 0), q: q ?? r.q });
    if (!q) { onRound?.().catch(() => {}); wait(box, 260, () => setRound(r => r && { ...r, over: true })); }
  }
  const again = () => {
    const last = round?.q.way ?? null;
    setFx({}); setPlayed(newRound({ deck, asked: new Set([...known, ...skip]), rnd }, last, pct));
  };

  if (!seed) return <div className="cg" />;
  if (!round) return <div className="cg"><div className="cg-card cg-done"><span className="cg-tab cg-lime">Who’s close</span>
    <h2>{deck.people.length < 2 ? 'Not enough classmates here yet' : 'You’ve been through everyone'}</h2>
    <p>{deck.people.length < 2 ? 'Come back once your class is on Loopd.' : 'Every pair has an answer for now. Thanks for filling in the map.'}</p>
    <div className="cg-mp"><span>Map</span><span className="cg-bar"><i style={{ width: `${pct}%` }} /></span><b>{pct}%</b></div></div></div>;

  const q = round.q, last = round.recs[round.recs.length - 1];

  /* ---------- A · Pick the closest: pick a tile (pick again to change it), then Submit ---------- */
  const playA = (q: Extract<Q, { way: 'A' }>) => {
    const picked = q.opts.find(p => p.id === fx.pick);
    const submit = (box: HTMLElement) => { if (waiting(box) || !picked) return; wait(box, 220, () => answer(box, q.top, [picked], 3, 'Close', c => askA(c, me ? me : picked, q.top))); };
    const none = (box: HTMLElement) => { if (waiting(box)) return; setFx({ out: q.opts.map(p => p.id) }); wait(box, 240, () => answer(box, q.top, q.opts, null, 'Not sure', c => askA(c, me))); };
    return <>
      <div className="cg-subj">
        <Face p={q.top} size="md" /><span className="cg-nm cg-big">{W(q.top)}</span>
        {q.from && !me && <span className="cg-chain">Picked for {q.from.first}</span>}
      </div>
      <p className="cg-ql">Who {isAre(q.top)} {w(q.top)} closest to?</p>
      <div className="cg-grid4">{q.opts.map((p, i) => <button type="button" key={`${round.n}-${p.id}`} className="cg-tile cg-enter" style={{ animationDelay: `${i * 35}ms` }}
        aria-pressed={fx.pick === p.id} data-dim={fx.out?.includes(p.id) || undefined}
        onClick={e => { if (!waiting(boxOf(e.currentTarget))) setFx({ pick: p.id }); }}>
        <Face p={p} size="md" /><span className="cg-nm">{p.first}</span></button>)}</div>
      <div className="cg-foot">
        <button type="button" className="cg-btn cg-out" onClick={e => none(boxOf(e.currentTarget))}>Not sure</button>
        <button type="button" className="cg-btn cg-ink" disabled={!picked} onClick={e => submit(boxOf(e.currentTarget))}>Submit</button>
      </div>
    </>;
  };

  /* ---------- B · Swipe the pair ---------- */
  const playB = (q: Extract<Q, { way: 'B' }>) => {
    const [a, b] = q.cur;
    const fly = (d: 'l' | 'r' | 'u' | 's', from: Element, dx = 0, dy = 0) => {
      const box = boxOf(from), card = box.querySelector<HTMLElement>('.cg-sw.cg-top'), under = box.querySelector<HTMLElement>('.cg-sw.cg-under');
      if (waiting(box) || !card) return;
      card.style.transition = 'transform .3s cubic-bezier(.4,0,.7,.6), opacity .3s';
      card.style.transform = { r: `translate(${dx + 520}px, ${dy + 40}px) rotate(24deg)`, l: `translate(${dx - 520}px, ${dy + 40}px) rotate(-24deg)`, u: `translate(${dx}px, ${dy - 760}px)`, s: 'translateY(40px) scale(.9)' }[d];
      if (d === 's') card.style.opacity = '0'; else card.querySelector<HTMLElement>(`.cg-s-${d}`)!.style.opacity = '1';
      if (under) { under.style.transition = 'transform .28s var(--cs-ease), opacity .28s'; under.style.transform = 'none'; under.style.opacity = '1'; }
      const lv = ({ r: 3, u: 2, l: null, s: null } as const)[d];
      wait(box, 300, () => { box.querySelector('.cg-game')?.removeAttribute('data-lean'); answer(box, a, [b], lv, { r: 'Close', u: 'Hang out', l: 'Not close', s: 'Don’t know' }[d], c => q.next && !c.asked.has(pairOf(q.next[0].id, q.next[1].id)) ? { way: 'B', cur: q.next, next: pairB(c, q.next) } : askB(c)); });
    };
    const lean = (el: HTMLElement, dx: number, dy: number) => {
      const up = -dy > Math.abs(dx) ? Math.min(1, -dy / 110) : 0, r = up ? 0 : Math.max(0, Math.min(1, dx / 110)), l = up ? 0 : Math.max(0, Math.min(1, -dx / 110));
      for (const [k, v] of [['r', r], ['l', l], ['u', up]] as const) el.querySelector<HTMLElement>(`.cg-s-${k}`)!.style.opacity = String(v);
      const hot = r > .6 ? 'r' : l > .6 ? 'l' : up > .6 ? 'u' : ''; const g = el.closest('.cg-game'); if (hot) g?.setAttribute('data-lean', hot); else g?.removeAttribute('data-lean');
    };
    const card = (pair: [P, P], top: boolean) => {
      const sh = shared(pair[0], pair[1]);
      return <>
        <span className="cg-tab cg-mid">{W(pair[0])} and {pair[1].first} are…</span>
        <div className="cg-duo"><div className="cg-who"><Face p={pair[0]} size="xl" /><span className="cg-nm">{W(pair[0])}</span></div><span className="cg-amp">&amp;</span>
          <div className="cg-who"><Face p={pair[1]} size="xl" /><span className="cg-nm">{pair[1].first}</span></div></div>
        <div className="cg-shared">{sh.slice(0, 2).map(g => <span key={g} className="cg-gp">Both in {g}</span>)}</div>
        {top && <><span className="cg-stamp cg-s-r">Close</span><span className="cg-stamp cg-s-l">Not really</span><span className="cg-stamp cg-s-u">Hang out</span></>}
      </>;
    };
    return <>
      <div className="cg-stack">
        {q.next && <div key={`u${round.n}`} className="cg-sw cg-under cg-fade">{card(q.next, false)}</div>}
        <Fling key={`t${round.n}`} className="cg-sw cg-top"
          onMove={(el, dx, dy) => { el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx * .05}deg)`; lean(el, dx, dy); }}
          onRelease={(el, dx, dy, vx, vy) => {
            const upish = -dy > Math.abs(dx);
            const d = upish && (dy < -100 || (vy < -.5 && dy < -30)) ? 'u' : !upish && (dx > 100 || (vx > .5 && dx > 30)) ? 'r' : !upish && (dx < -100 || (vx < -.5 && dx < -30)) ? 'l' : null;
            if (d) return fly(d, el, dx, dy);
            el.style.transition = 'transform .22s var(--cs-ease)'; el.style.transform = ''; lean(el, 0, 0);
          }}>{card(q.cur, true)}</Fling>
      </div>
      <div className="cg-acts3">
        <button type="button" className="cg-btn cg-act-l" onClick={e => fly('l', e.currentTarget)}><Arrow d="l" />Not really</button>
        <button type="button" className="cg-btn cg-hang cg-act-u" onClick={e => fly('u', e.currentTarget)}><Arrow d="u" />Hang out</button>
        <button type="button" className="cg-btn cg-lime cg-act-r" onClick={e => fly('r', e.currentTarget)}>Close<Arrow d="r" /></button>
      </div>
      <div className="cg-skip"><button type="button" className="cg-btn cg-out cg-btn-sm" onClick={e => fly('s', e.currentTarget)}>Don’t know</button></div>
    </>;
  };

  /* ---------- C · Who's closer (never "This or that": that is a club game of its own) ---------- */
  const playC = (q: Extract<Q, { way: 'C' }>) => {
    const tap = (side: 'l' | 'r', box: HTMLElement) => {
      if (waiting(box)) return;
      const p = q[side], other = side === 'l' ? q.r : q.l, twice = q.champ === p.id;
      setFx({ pick: p.id, out: twice ? [q.l.id, q.r.id] : [other.id] });
      wait(box, twice ? 380 : 300, () => answer(box, q.who, [p], twice ? 3 : 2, twice ? 'Close' : 'Hang out', c => {
        if (twice) return askC(c, q.who);
        const [fresh] = freshFor(c, q.who, 1, [p]); if (!fresh) return askC(c, q.who);
        return { ...q, [side === 'l' ? 'r' : 'l']: fresh, champ: p.id } as Q;
      }));
    };
    const both = (lv: Lv, box: HTMLElement) => { if (waiting(box)) return; setFx({ out: [q.l.id, q.r.id] }); wait(box, 260, () => answer(box, q.who, [q.l, q.r], lv, lv ? 'Hang out' : 'Neither', c => askC(c, q.who))); };
    const tile = (side: 'l' | 'r') => {
      const p = q[side], sh = shared(q.who, p);
      return <button type="button" key={`${side}-${p.id}`} className="cg-tile cg-enter" data-champ={q.champ === p.id || undefined}
        data-picked={fx.pick === p.id || undefined} data-gone={fx.out?.includes(p.id) ? side : undefined} onClick={e => tap(side, boxOf(e.currentTarget))}>
        {q.champ === p.id && <span className="cg-keep">Pick again for Close</span>}
        <Face p={p} size="xl" /><span className="cg-nm">{p.first}</span><span className="cg-gp" data-none={sh.length ? undefined : true}>{sh.length ? `Both in ${sh[0]}` : ' '}</span></button>;
    };
    return <>
      <div className="cg-csubj"><Face p={q.who} size="sm" /><div><b>{q.who.id === me?.id ? 'Your round' : `${q.who.first}’s round`}</b>
        {q.who.groups.length > 0 && <small>{q.who.groups.slice(0, 2).map(g => deck.groups[g]).join(' · ')}</small>}</div></div>
      <div className="cg-card cg-q"><span className="cg-tab">Who’s closer</span><p className="cg-ql">Who {isAre(q.who)} {w(q.who)} closer to?</p>
        <div className="cg-duel">{tile('l')}<span className="cg-or">or</span>{tile('r')}</div>
      </div>
      <div className="cg-acts2"><button type="button" className="cg-btn cg-out" onClick={e => both(null, boxOf(e.currentTarget))}>Neither</button><button type="button" className="cg-btn cg-hang" onClick={e => both(2, boxOf(e.currentTarget))}>Both</button></div>
    </>;
  };

  /* ---------- D · Sort the crowd ---------- */
  const playD = (q: Extract<Q, { way: 'D' }>) => {
    const p = q.queue[q.i], rest = q.queue.slice(q.i + 1);
    const send = (z: Zone, from: Element) => {
      const box = boxOf(from), card = box.querySelector<HTMLElement>('.cg-fl'), zone = box.querySelector<HTMLElement>(`.cg-zone[data-z="${z}"]`);
      if (waiting(box) || !card || !zone || !p) return;
      const f = card.getBoundingClientRect(), t = zone.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(card).transform);
      zone.dataset.over = '1';
      card.style.transition = 'transform .26s cubic-bezier(.4,0,.6,1), opacity .26s';
      card.style.transform = `translate(${m.m41 + t.left + t.width / 2 - f.left - f.width / 2}px, ${m.m42 + t.top + t.height / 2 - f.top - f.height / 2}px) scale(.25)`; card.style.opacity = '.4';
      wait(box, 260, () => { delete zone.dataset.over; answer(box, q.who, [p], z === 'c' ? 3 : z === 'h' ? 2 : null, z === 'c' ? 'Close' : z === 'h' ? 'Hang out' : 'Don’t know', () => ({ ...q, i: q.i + 1, zones: { ...q.zones, [z]: [...q.zones[z], p] } })); });
    };
    const zones = (el: Element) => [...boxOf(el).querySelectorAll<HTMLElement>('.cg-zone')];
    const hit = (el: Element, x: number, y: number) => zones(el).find(zn => { const r = zn.getBoundingClientRect(); return x > r.left - 8 && x < r.right + 8 && y > r.top - 20 && y < r.bottom + 8; });
    const centre = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; };
    return <>
      <div className="cg-card cg-q cg-dq"><span className="cg-tab">How close {isAre(q.who)} {w(q.who)} to {p ? p.first : '…'}?</span>
        <div className="cg-subj cg-small"><Face p={q.who} size="md" /><span className="cg-nm cg-big">{W(q.who)}</span></div>
        <div className="cg-dstage">{p && <Fling key={`${round.n}-${p.id}`} className="cg-fl cg-enter"
          onMove={(el, dx, dy) => {
            el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx * .04}deg) scale(${dy > 40 ? .85 : 1})`;
            const [x, y] = centre(el), z = hit(el, x, y); zones(el).forEach(zn => { if (zn === z) zn.dataset.over = '1'; else delete zn.dataset.over; });
          }}
          onRelease={(el, dx, dy, vx, vy) => {
            zones(el).forEach(zn => delete zn.dataset.over);
            const [x, y] = centre(el), px = x + vx * 140;
            let z = hit(el, px, y + vy * 140);
            if (!z && (dy > 70 || vy > .5)) z = zones(el).reduce((a, b) => Math.abs(b.getBoundingClientRect().left + b.offsetWidth / 2 - px) < Math.abs(a.getBoundingClientRect().left + a.offsetWidth / 2 - px) ? b : a);
            if (z) return send(z.dataset.z as Zone, el);
            el.style.transition = 'transform .22s var(--cs-ease)'; el.style.transform = '';
          }}><Face p={p} size="lg" /><span className="cg-nm">{p.first}</span></Fling>}</div>
        <div className="cg-queue">{rest.map(x => <Face key={x.id} p={x} size="xs" />)}<small>{rest.length ? `${rest.length} more after ${p?.first ?? ''}` : 'Last one'}</small></div>
      </div>
      <div className="cg-zones">{([['c', 'Close'], ['h', 'Hang out'], ['d', 'Don’t know']] as const).map(([z, label]) =>
        <button type="button" key={z} className={`cg-zone cg-z-${z}`} data-z={z} onClick={e => send(z, e.currentTarget)}><span className="cg-tab">{label}</span>
          {q.zones[z].map(x => <Face key={x.id} p={x} size="sm" />)}</button>)}</div>
    </>;
  };

  const recText = (rec: Rec) => `${W(rec.a)} and ${rec.bs.length > 2 ? `${rec.bs.length} others` : rec.bs.map(b => b.first).join(' and ')}`;
  const faces = (rec: Rec) => [rec.a, ...rec.bs].slice(0, 3).map(p => <Face key={p.id} p={p} size="xs" />);
  const segs = Array.from({ length: round.len }, (_, i) => <i key={i} data-on={i < round.n ? 'done' : i === round.n ? 'now' : undefined} />);

  return <div className="cg">
    <div className="cg-hd">
      <span className="cg-map"><span className="cg-bar"><i style={{ width: `${pct}%` }} /></span>Map <b>{pct}%</b></span>
      {failed && <span className="cg-failed" role="status">Not saved</span>}
      <button type="button" className="cg-quit" aria-label="End this round" onClick={e => { if (!waiting(boxOf(e.currentTarget))) setRound(r => r && { ...r, over: true }); }}>
        <svg viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>
    </div>
    <div className="cg-pr"><div className="cg-segs"><b>Question {Math.min(round.n + 1, round.len)} of {round.len}</b>{segs}</div>
      <span className="cg-ties">+{round.ties} {round.ties === 1 ? 'tie' : 'ties'}{last?.lv && <span key={round.n} className="cg-pop">+{last.bs.length}</span>}</span></div>
    <div className="cg-game">{q.way === 'A' ? playA(q) : q.way === 'B' ? playB(q) : q.way === 'C' ? playC(q) : playD(q)}</div>
    <div key={round.n} className={`cg-sv${last ? ' cg-flash' : ''}`}><span className="cg-tab">Saves</span>
      {last ? <><span className="cg-faces">{faces(last)}</span><span className="cg-txt">{recText(last)}</span><Tag rec={last} /></>
        : <span className="cg-txt"><small>Close and Hang out save as you go.</small></span>}</div>

    {round.over && <div className="cg-end">
      <div className="cg-card cg-endc"><span className="cg-tab cg-lime">Round done</span>
        <h2>You marked <em>{round.ties} {round.ties === 1 ? 'tie' : 'ties'}</em></h2>
        <div className="cg-mp"><span>{round.startPct === pct ? 'Map' : `Map ${round.startPct}%`}</span><span className="cg-bar"><i style={{ width: `${pct}%` }} /></span><b>{pct}%</b></div>
        <div className="cg-list"><span className="cg-sub">This round</span><div className="cg-rows">
          {round.recs.length ? round.recs.map((rec, i) => <div key={i} className="cg-er"><span className="cg-faces">{faces(rec)}</span><span className="cg-t">{recText(rec)}</span><Tag rec={rec} /></div>)
            : <div className="cg-er"><span className="cg-t">No answers this round</span></div>}</div></div>
      </div>
      <div className="cg-endacts">
        {back && <Link className="cg-btn cg-ink" href={back}>Back to Today</Link>}
        <button type="button" className={`cg-btn ${back ? 'cg-out' : 'cg-ink'}`} onClick={again}>Play another round</button>
      </div>
    </div>}
  </div>;
}
