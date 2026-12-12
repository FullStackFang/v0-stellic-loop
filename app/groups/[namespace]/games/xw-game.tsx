'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Crossword, XwEntry } from '@/lib/games/crossword';

// The class crossword (public/demo/mockups-class-crossword.html). Tap a square or a clue, then type; tapping the square
// you are on again turns to the other name through it. A name filled in right turns green and its clue shows the
// classmate's face and first name. Reveal fills the name you are on. Once every name is in, the day counts as played.

const key = (r: number, c: number) => `${r},${c}`;
const cellsOf = (e: XwEntry) => Array.from({ length: e.answer.length }, (_, i) => e.across ? key(e.r, e.c + i) : key(e.r + i, e.c));
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function XwGame({ puzzle, done }: { puzzle: Crossword; done: () => Promise<void> }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const { entries, rows, cols } = puzzle;
  const cells = useMemo(() => entries.map(cellsOf), [entries]);
  const owners = useMemo(() => {
    const at = new Map<string, number[]>();
    cells.forEach((list, i) => list.forEach(k => at.set(k, [...(at.get(k) ?? []), i])));
    return at;
  }, [cells]);
  const numbers = useMemo(() => new Map(entries.map(e => [key(e.r, e.c), e.n])), [entries]);
  const letter = useMemo(() => { const at = new Map<string, string>(); entries.forEach((e, i) => cells[i].forEach((k, j) => at.set(k, e.answer[j]))); return at; }, [entries, cells]);

  const [typed, setTyped] = useState<Record<string, string>>({});
  const [cur, setCur] = useState(0), [pos, setPos] = useState(0);
  const [secs, setSecs] = useState(0), [failed, setFailed] = useState(false);
  const rightIn = (now: Record<string, string>, i: number) => cells[i].every(k => now[k] === letter.get(k));
  const right = (i: number) => rightIn(typed, i);
  const solved = entries.every((_, i) => right(i));

  useEffect(() => { if (solved) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t); }, [solved]);
  /** Every change of letters goes through here: the one that fills the last name in counts the day. */
  const commit = (next: Record<string, string>) => {
    setTyped(next);
    if (entries.every((_, i) => rightIn(next, i))) done().catch(() => setFailed(true));
  };

  const focus = () => input.current?.focus({ preventScroll: true });
  const pick = (i: number, at?: number) => {
    setCur(i);
    setPos(at ?? Math.max(0, cells[i].findIndex(k => !typed[k])));
    focus();
  };
  const tap = (k: string) => {
    const mine = owners.get(k) ?? [];
    if (!mine.length) return;
    const here = cells[cur][pos] === k;
    const i = here && mine.length > 1 ? mine.find(o => o !== cur)! : mine.includes(cur) ? cur : mine[0];
    pick(i, cells[i].indexOf(k));
  };
  /** After a letter: the next square of the name, or once the name is full, the first open square of the next name. */
  const step = (next: Record<string, string>) => {
    if (pos + 1 < cells[cur].length) { setPos(pos + 1); return; }
    for (let d = 1; d <= entries.length; d++) {
      const i = (cur + d) % entries.length, open = cells[i].findIndex(k => !next[k]);
      if (open >= 0) { setCur(i); setPos(open); return; }
    }
  };
  const type = (ch: string) => {
    if (solved) return;
    const k = cells[cur][pos], next = { ...typed, [k]: ch.toUpperCase() };
    commit(next);
    step(next);
  };
  const back = () => {
    if (solved) return;
    const k = cells[cur][pos];
    if (typed[k]) { const next = { ...typed }; delete next[k]; commit(next); return; }
    if (pos > 0) { const prev = cells[cur][pos - 1], next = { ...typed }; delete next[prev]; commit(next); setPos(pos - 1); }
  };
  const reveal = () => {
    const next = { ...typed };
    cells[cur].forEach(k => { next[k] = letter.get(k)!; });
    commit(next);
    focus();
  };

  const e = entries[cur];
  const clue = (i: number) => {
    const each = entries[i], ok = right(i);
    return <button type="button" key={i} className="kg-xw-clue" aria-current={i === cur} onClick={() => pick(i)}>
      <span className="kg-xw-n">{ok
        // eslint-disable-next-line @next/next/no-img-element -- animal faces from public/animals
        ? <img src={each.face} alt="" />
        : each.n}</span>
      <span>{each.clue}</span>
      <span className="kg-xw-len">{ok ? each.name : `${each.answer.length} letters`}</span>
    </button>;
  };
  const on = new Set(cells[cur]);
  const grid = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = key(r, c), mine = owners.get(k);
    if (!mine) { grid.push(<span key={k} className="kg-xw-gap" />); continue; }
    const n = numbers.get(k);
    grid.push(<button type="button" key={k} className="kg-xw-sq" aria-label={`Square ${r + 1}, ${c + 1}`}
      data-ok={mine.some(right) || undefined} data-at={(k === cells[cur][pos] && !solved) || undefined} data-on={on.has(k) || undefined}
      onClick={() => tap(k)}>{n && <small>{n}</small>}{typed[k] ?? ''}</button>);
  }

  return <div className="kg-xw">
    <span className="kg-xw-time" aria-label="Time">{clock(secs)}</span>
    {solved
      ? <div className="kg-xw-done" role="status">Solved in {clock(secs)}</div>
      : <div className="kg-xw-now" aria-live="polite"><span className="kg-xw-n">{e.n} {e.across ? 'across' : 'down'}</span><span>{e.clue}</span></div>}
    <div className="kg-xw-body">
      <div className="kg-xw-grid" style={{ '--cols': cols } as CSSProperties} role="group" aria-label="The crossword">{grid}</div>
      <div className="kg-xw-list">
        <h3>Across</h3>{entries.flatMap((each, i) => each.across ? [clue(i)] : [])}
        <h3>Down</h3>{entries.flatMap((each, i) => each.across ? [] : [clue(i)])}
      </div>
    </div>
    <input ref={input} className="kg-xw-in" aria-label="Type a letter" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
      value="" onChange={ev => { const ch = ev.target.value.slice(-1); if (/^[a-z]$/i.test(ch)) type(ch); }}
      onKeyDown={ev => {
        if (ev.key === 'Backspace') { ev.preventDefault(); back(); }
        else if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { ev.preventDefault(); setPos(p => Math.min(cells[cur].length - 1, p + 1)); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { ev.preventDefault(); setPos(p => Math.max(0, p - 1)); }
      }} />
    <div className="kg-bts">
      {solved
        ? <button type="button" className="kg-btn" onClick={() => router.refresh()}>See today</button>
        : <button type="button" className="kg-btn kg-out" onClick={reveal}>Reveal this name</button>}
    </div>
    <p className="kg-said" role={failed ? 'alert' : 'status'}>{failed ? 'Not saved. Try again from Today.' : ''}</p>
  </div>;
}
