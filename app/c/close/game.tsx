'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { inkBlot } from '@/lib/campus/ink-blot';
import type { GameDeck, GamePerson } from '@/lib/people/close-game';
import { pairOf } from '@/lib/people/pair-key';
import './game.css';

// Who's close, the phone game (people-graph D20), ported from public/demo/mockups-close-game.html and drawn on the Puzzle
// box board (openspec club-games-nyt D4). Each round asks in one of three ways, picked at random and never the same way
// twice running: A pick the closest, C who's closer, D sort the crowd; a
// tap is the answer in each (B, rating two other classmates as a pair, was dropped). Close (3)
// and Hang out (2) save as they are given; every other answer saves nothing and only keeps the pair from being asked again in
// this visit. Ties change, so nothing is settled for good: a pair answered more than three weeks ago comes back to be
// confirmed or changed (the deck's `recent` holds the rest back), and once everything is recent the oldest come back anyway.

type P = GamePerson;
type Way = 'A' | 'C' | 'D';
type Lv = 2 | 3 | null;
type Zone = 'c' | 'h' | 'd';
type Rec = { a: P; bs: P[]; lv: Lv; label: string };
type Q =
  | { way: 'A'; top: P; opts: P[]; from: P | null }
  | { way: 'C'; who: P; l: P; r: P; champ: string | null }
  | { way: 'D'; who: P; queue: P[]; i: number; zones: Record<Zone, P[]> };
type Round = { q: Q; n: number; len: number; recs: Rec[]; ties: number; startPct: number; over: boolean };
type Ctx = { deck: GameDeck; asked: Set<string>; rnd: () => number };

/** How much of the map is filled, to a tenth while it is under 10%, so the first answers show. */
const mapPct = (n: number, of: number) => { const v = of ? Math.min(100, n / of * 100) : 100; return v < 10 ? Math.round(v * 10) / 10 : Math.round(v); };
const WAYS: Way[] = ['A', 'C', 'D'];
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
function askC(c: Ctx, who?: P): Q | null {
  const s = who && freshFor(c, who, 2).length === 2 ? who : subjectWith(c, 2); if (!s) return null;
  const [l, r] = freshFor(c, s, 2); return { way: 'C', who: s, l, r, champ: null };
}
function askD(c: Ctx): Q | null {
  const who = subjectWith(c, 6) ?? subjectWith(c, 1);
  return who ? { way: 'D', who, queue: freshFor(c, who, 6), i: 0, zones: { c: [], h: [], d: [] } } : null;
}
const ASK: Record<Way, (c: Ctx) => Q | null> = { A: askA, C: askC, D: askD };

/** A new round in a way picked at random, other than the last one when another way still has questions. When every pair
    is held back, the round is drawn again from everyone but this visit's answers, so there is always something to confirm. */
function newRound(c: Ctx, last: Way | null, pct: number, visit?: Set<string>): Round | null {
  return roundOf(c, last, pct) ?? (visit ? roundOf({ ...c, asked: visit }, last, pct) : null);
}
function roundOf(c: Ctx, last: Way | null, pct: number): Round | null {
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

/** The game's box, found from any element in it. While an answer shows, it is marked waiting and presses do nothing. */
const boxOf = (el: Element) => el.closest<HTMLElement>('.cg')!;
const waiting = (box: HTMLElement) => box.dataset.wait === '1';
function wait(box: HTMLElement, ms: number, then: () => void) { box.dataset.wait = '1'; setTimeout(() => { delete box.dataset.wait; then(); }, ms); }

const Tag = ({ rec }: { rec: Rec }) => <span className={`cg-lv cg-lv${rec.lv ?? 0}`}>{rec.label}</span>;

/**
 * `onRound` is told when a round is played through (a club's games count it as Who's close played today); `back`, when
 * given, is where "Back to Today" leads from the end of a round.
 */
export function CloseGame({ deck, save, onRound, back }: { deck: GameDeck; save: (a: string, b: string, level: number) => Promise<void>; onRound?: () => Promise<void>; back?: string }) {
  const seed = useSyncExternalStore(still, () => SEED, () => '');
  const rnd = useMemo(() => runFrom(seed), [seed]);
  const [known, setKnown] = useState(() => new Set(deck.known));
  /** Pairs answered in this visit, whatever the answer: never asked twice in one visit. */
  const [skip, setSkip] = useState(() => new Set<string>());
  const pctOf = (k: Set<string>) => mapPct(k.size, deck.possible);
  const playable = deck.mode === 'member' ? !!deck.me && deck.people.length > 0 : deck.people.length >= 2;
  const first = useMemo(() => seed && playable ? newRound({ deck, asked: new Set(deck.recent), rnd }, null, mapPct(deck.known.length, deck.possible), new Set()) : null, [seed, playable, deck, rnd]);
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
    const keys = bs.map(b => pairOf(a.id, b.id)), c: Ctx = { deck, asked: new Set([...deck.recent, ...skip, ...keys]), rnd };
    setSkip(s => new Set([...s, ...keys]));
    if (lv) {
      const had = keys.map(k => known.has(k));
      setKnown(k => new Set([...k, ...keys]));
      bs.forEach((b, i) => save(a.id, b.id, lv).catch(() => { setFailed(true); if (!had[i]) setKnown(k => { const n = new Set(k); n.delete(keys[i]); return n; }); }));
    }
    // When every pair left is recent, the oldest come back rather than the round ending early.
    const n = round.n + 1, q = n < round.len ? next(c) ?? next({ ...c, asked: new Set([...skip, ...keys]) }) : null;
    setFailed(false); setFx({});
    setRound(r => r && { ...r, n, recs: [...r.recs, { a, bs, lv, label }], ties: r.ties + (lv ? bs.length : 0), q: q ?? r.q });
    if (!q) { onRound?.().catch(() => {}); wait(box, 260, () => setRound(r => r && { ...r, over: true })); }
  }
  const again = () => {
    const last = round?.q.way ?? null;
    setFx({}); setPlayed(newRound({ deck, asked: new Set([...deck.recent, ...skip]), rnd }, last, pct, skip));
  };

  if (!seed) return <div className="cg" />;
  if (!round) return <div className="cg"><div className="cg-card cg-done"><span className="cg-tab cg-lime">Who’s close</span>
    <h2>Not enough classmates here yet</h2>
    <p>Come back once your class is on Loopd.</p>
    <div className="cg-mp"><span>Map</span><span className="cg-bar"><i style={{ width: `${pct}%` }} /></span><b>{pct}%</b></div></div></div>;

  const q = round.q, last = round.recs[round.recs.length - 1];

  /* ---------- A · Pick the closest: a tap is the answer; the pair comes back in a few weeks to be changed ---------- */
  const playA = (q: Extract<Q, { way: 'A' }>) => {
    const pick = (box: HTMLElement, picked: P) => {
      if (waiting(box)) return;
      setFx({ pick: picked.id, out: q.opts.filter(p => p.id !== picked.id).map(p => p.id) });
      wait(box, 280, () => answer(box, q.top, [picked], 3, 'Close', c => askA(c, me ? me : picked, q.top)));
    };
    const none = (box: HTMLElement) => { if (waiting(box)) return; setFx({ out: q.opts.map(p => p.id) }); wait(box, 240, () => answer(box, q.top, q.opts, null, 'Not sure', c => askA(c, me))); };
    return <>
      <div className="cg-subj cg-a-you">
        <Face p={q.top} size="md" /><span className="cg-nm cg-big">{W(q.top)}</span>
        {q.from && !me && <span className="cg-chain">Picked for {q.from.first}</span>}
      </div>
      <p className="cg-ql cg-a-q">Who {isAre(q.top)} {w(q.top)} closest to?</p>
      <div className="cg-grid4 cg-a-four">{q.opts.map((p, i) => <button type="button" key={`${round.n}-${p.id}`} className="cg-tile cg-enter" style={{ animationDelay: `${i * 35}ms` }}
        aria-pressed={fx.pick === p.id} data-dim={fx.out?.includes(p.id) || undefined}
        onClick={e => pick(boxOf(e.currentTarget), p)}>
        <Face p={p} size="md" /><span className="cg-nm">{p.first}</span></button>)}</div>
      <div className="cg-foot cg-a-foot">
        <button type="button" className="cg-btn cg-out" onClick={e => none(boxOf(e.currentTarget))}>Not sure</button>
      </div>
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
    return <>
      <div className="cg-card cg-q cg-dq"><span className="cg-tab">How close {isAre(q.who)} {w(q.who)} to {p ? p.first : '…'}?</span>
        <div className="cg-subj cg-small"><Face p={q.who} size="md" /><span className="cg-nm cg-big">{W(q.who)}</span></div>
        <div className="cg-dstage">{p && <div key={`${round.n}-${p.id}`} className="cg-fl cg-enter"><Face p={p} size="lg" /><span className="cg-nm">{p.first}</span></div>}</div>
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
    <div className="cg-game" data-way={q.way}>{q.way === 'A' ? playA(q) : q.way === 'C' ? playC(q) : playD(q)}</div>
    <div key={round.n} className={`cg-sv${last ? ' cg-flash' : ''}`}><span className="cg-tab">Saves</span>
      {last ? <><span className="cg-faces">{faces(last)}</span><span className="cg-txt">{recText(last)}</span><Tag rec={last} /></>
        : <span className="cg-txt"><small>{q.way === 'A' ? 'A tap is the answer. It saves as you go.' : 'Close and Hang out save as you go.'}</small></span>}</div>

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
