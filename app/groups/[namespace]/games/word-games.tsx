'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Bee, Four, Shown, Strands, TeamRound } from '@/lib/games/word-games';

// The four word games of the club's Today (public/demo/mockups-games-ideas.html): Class Bee, Class Strands, Fours and
// Team guesser. Each is the day's puzzle from the class list; a classmate found shows who they are. Finishing (or
// giving up) counts the day as played, through `done`.

type Done = () => Promise<void>;

/** A classmate once found: face, first name, who they are. */
function Found({ who }: { who: Shown }) {
  return <div className="kg-wg-who">
    {/* eslint-disable-next-line @next/next/no-img-element -- animal faces from public/animals */}
    <img src={who.face} alt="" />
    <b>{who.name}</b>{who.role && <span>{who.role}</span>}
  </div>;
}

/** Says a word for a moment over the board: "Not in the class", "One away". */
function useFlash(): [string, (text: string) => void] {
  const [text, setText] = useState(''), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return [text, (next: string) => { setText(next); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setText(''), 1600); }];
}

/** Saves the day once, and the end of every game: what it says, and the way back to Today. */
function useFinish(done: Done) {
  const router = useRouter();
  const [over, setOver] = useState(false), [failed, setFailed] = useState(false);
  const finish = () => { if (over) return; setOver(true); done().catch(() => setFailed(true)); };
  const end = (line: string) => over && <>
    <div className="kg-xw-done" role="status">{line}</div>
    <div className="kg-bts"><button type="button" className="kg-btn" onClick={() => router.refresh()}>See today</button></div>
    <p className="kg-said" role={failed ? 'alert' : 'status'}>{failed ? 'Not saved. Try again from Today.' : ''}</p>
  </>;
  return { over, finish, end };
}

// ---- Class Bee ----

export function BeeGame({ bee, done }: { bee: Bee; done: Done }) {
  const [ring, setRing] = useState(bee.ring), [typed, setTyped] = useState(''), [found, setFound] = useState<string[]>([]);
  const [flash, say] = useFlash();
  const { over, finish, end } = useFinish(done);
  const letters = [bee.mid, ...ring];
  const enter = () => {
    const word = typed;
    setTyped('');
    if (word.length < 3) return say('Too short');
    if (!word.includes(bee.mid)) return say('Use the middle letter');
    if (found.includes(word)) return say('Already found');
    const hit = bee.names.find(n => n.word === word);
    if (!hit) return say('Not in the class');
    const next = [...found, word];
    setFound(next);
    say(`${hit.people[0].name} · nice`);
    if (next.length === bee.names.length) finish();
  };
  const key = (k: string) => {
    if (over) return;
    if (k === 'Enter') enter();
    else if (k === 'Backspace') setTyped(t => t.slice(0, -1));
    else if (letters.includes(k.toUpperCase()) && typed.length < 12) setTyped(t => t + k.toUpperCase());
  };
  const keyRef = useRef(key);
  useEffect(() => { keyRef.current = key; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^[a-z]$/i.test(e.key) || e.key === 'Enter' || e.key === 'Backspace') { e.preventDefault(); keyRef.current(e.key); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const n = found.length, of = bee.names.length, shown = over ? bee.names.map(b => b.word) : found;
  return <div className="kg-wg kg-bee">
    <div className="kg-wg-play">
      <div className="kg-bee-typed" aria-live="polite" aria-label="Your word">{[...typed].map((ch, i) => <span key={i} data-mid={ch === bee.mid || undefined}>{ch}</span>)}</div>
      <span className="kg-wg-flash" role="status">{flash}</span>
      <div className="kg-bee-hive" role="group" aria-label="Letters">
        {letters.map((ch, i) => <button type="button" key={ch} className="kg-bee-hx" data-mid={i === 0 || undefined} style={{ '--at': i } as CSSProperties} disabled={over} onClick={() => key(ch)}>{ch}</button>)}
      </div>
      {!over && <div className="kg-bts">
        <button type="button" className="kg-btn kg-out" onClick={() => key('Backspace')}>Delete</button>
        <button type="button" className="kg-btn kg-out" aria-label="Shuffle the letters" onClick={() => setRing(r => [...r.slice(1), r[0]].sort(() => Math.random() - .5))}>Shuffle</button>
        <button type="button" className="kg-btn" onClick={enter}>Enter</button>
      </div>}
    </div>
    <div className="kg-wg-side">
      <h3>{n} of {of} classmates</h3>
      <div className="kg-wg-bar"><i style={{ width: `${n / of * 100}%` }} /></div>
      {shown.map(word => bee.names.find(b => b.word === word)!.people.map((who, i) => <Found key={`${word}${i}`} who={who} />))}
      {!over && n < of && <button type="button" className="kg-btn kg-out kg-sm" onClick={finish}>Show the rest</button>}
      {end(n === of ? 'Every classmate found' : `${n} of ${of} found`)}
    </div>
  </div>;
}

// ---- Class Strands ----

const near = ([a, b]: [number, number], [c, d]: [number, number]) => Math.abs(a - c) <= 1 && Math.abs(b - d) <= 1;
const same = (x: [number, number][], y: [number, number][]) => x.length === y.length && x.every(([r, c], i) => y[i][0] === r && y[i][1] === c);

export function StrandsGame({ strands, line, done }: { strands: Strands; line: string; done: Done }) {
  const [path, setPath] = useState<[number, number][]>([]), [found, setFound] = useState<string[]>([]);
  const [flash, say] = useFlash();
  const { over, finish, end } = useFinish(done);
  const owner = (r: number, c: number) => strands.strands.find(s => s.cells.some(([a, b]) => a === r && b === c))!;
  const tap = (r: number, c: number) => {
    if (over || found.includes(owner(r, c).word)) return;
    const at = path.findIndex(([a, b]) => a === r && b === c);
    if (at >= 0) { setPath(path.slice(0, at)); return; }
    const last = path[path.length - 1];
    setPath(last && !near(last, [r, c]) ? [[r, c]] : [...path, [r, c]]);
  };
  const enter = () => {
    const word = path.map(([r, c]) => strands.letters[r][c]).join('');
    setPath([]);
    const hit = strands.strands.find(s => !found.includes(s.word) && same(s.cells, path));
    if (!hit) return say(word.length < 3 ? 'Too short' : strands.strands.some(s => s.word === word) ? 'Right name, other letters' : 'Not today’s');
    const next = [...found, hit.word];
    setFound(next);
    say(hit.theme ? 'The theme' : `${hit.who!.name} · found`);
    if (next.length === strands.strands.length) finish();
  };
  const names = strands.strands.filter(s => !s.theme), got = names.filter(s => over || found.includes(s.word));
  const lit = (r: number, c: number) => { const s = owner(r, c); return over || found.includes(s.word) ? (s.theme ? 'theme' : 'name') : path.some(([a, b]) => a === r && b === c) ? 'pick' : undefined; };
  return <div className="kg-wg kg-st">
    <div className="kg-wg-play">
      <div className="kg-st-hint"><small>Today’s theme</small><b className="kg-disp">{strands.hint}</b></div>
      <div className="kg-st-board" style={{ '--cols': strands.cols } as CSSProperties} role="group" aria-label="Letters">
        {strands.letters.flatMap((row, r) => row.map((ch, c) => <button type="button" key={`${r},${c}`} className="kg-st-l" data-lit={lit(r, c)} aria-label={`${ch}, row ${r + 1}, column ${c + 1}`} onClick={() => tap(r, c)}>{ch}</button>))}
      </div>
      <span className="kg-wg-flash" role="status">{flash}</span>
      {!over && <div className="kg-bts">
        <button type="button" className="kg-btn kg-out" onClick={() => setPath([])}>Clear</button>
        <button type="button" className="kg-btn" disabled={!path.length} onClick={enter}>Enter</button>
      </div>}
    </div>
    <div className="kg-wg-side">
      <h3>{over || found.includes(strands.theme) ? line : `${got.length} of ${names.length} found`}</h3>
      {got.map(s => <Found key={s.word} who={s.who!} />)}
      {!over && <button type="button" className="kg-btn kg-out kg-sm" onClick={finish}>Show the answers</button>}
      {end(found.length === strands.strands.length ? 'Every strand found' : 'The answers')}
    </div>
  </div>;
}

// ---- Fours ----

const TONES = ['oklch(88% 0.12 90)', 'oklch(86% 0.11 150)', 'oklch(86% 0.08 240)', 'oklch(84% 0.09 320)'];
const LIVES = 4;
/** A fixed mix of the sixteen, the same on the server and the phone: by a hash of each name. */
const mixed = (words: string[]) => { const h = (w: string) => [...w].reduce((n, ch) => Math.imul(n ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0; return [...words].sort((a, b) => h(a) - h(b)); };

export function FoursGame({ fours, done }: { fours: Four[]; done: Done }) {
  const all = fours.flatMap(g => g.people);
  const [order, setOrder] = useState(() => mixed(all.map(p => p.word))), [pick, setPick] = useState<string[]>([]);
  const [solved, setSolved] = useState<number[]>([]), [lives, setLives] = useState(LIVES);
  const [flash, say] = useFlash();
  const { over, finish, end } = useFinish(done);
  const groupOf = (word: string) => fours.findIndex(g => g.people.some(p => p.word === word));
  const shown = over ? [...solved, ...fours.map((_, i) => i).filter(i => !solved.includes(i))] : solved;
  const left = order.filter(word => !shown.includes(groupOf(word)));
  const toggle = (word: string) => { if (over) return; setPick(p => p.includes(word) ? p.filter(w => w !== word) : p.length < 4 ? [...p, word] : p); };
  const submit = () => {
    if (pick.length !== 4) return say('Pick four');
    const g = groupOf(pick[0]);
    if (pick.every(word => groupOf(word) === g)) {
      const next = [...solved, g];
      setSolved(next); setPick([]);
      if (next.length === fours.length) finish();
      return;
    }
    const most = Math.max(...fours.map((_, i) => pick.filter(word => groupOf(word) === i).length));
    say(most === 3 ? 'One away' : 'Not a group');
    if (lives - 1 <= 0) { setLives(0); finish(); } else setLives(lives - 1);
  };
  return <div className="kg-wg kg-four">
    <div className="kg-four-grid" role="group" aria-label="Classmates">
      {shown.map(i => <div key={`g${i}`} className="kg-four-done" style={{ background: TONES[i] }}>
        <b>{fours[i].label}</b><span>{fours[i].people.map(p => p.name).join(', ')}</span>
      </div>)}
      {left.map(word => { const who = all.find(p => p.word === word)!; return <button type="button" key={word} className="kg-four-t" aria-pressed={pick.includes(word)} onClick={() => toggle(word)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- animal faces from public/animals */}
        <img src={who.face} alt="" />{who.name}
      </button>; })}
    </div>
    <span className="kg-wg-flash" role="status">{flash}</span>
    {!over && <>
      <p className="kg-four-lives">Mistakes left {Array.from({ length: lives }, (_, i) => <i key={i} />)}</p>
      <div className="kg-bts">
        <button type="button" className="kg-btn kg-out" onClick={() => { setOrder(o => [...o].sort(() => Math.random() - .5)); }}>Shuffle</button>
        <button type="button" className="kg-btn kg-out" disabled={!pick.length} onClick={() => setPick([])}>Deselect</button>
        <button type="button" className="kg-btn" disabled={pick.length !== 4} onClick={submit}>Submit</button>
      </div>
    </>}
    {end(solved.length === fours.length ? 'All four groups' : `${solved.length} of 4 groups`)}
  </div>;
}

// ---- Team guesser ----

export function TeamGame({ rounds, done }: { rounds: TeamRound[]; done: Done }) {
  const [at, setAt] = useState(0), [picked, setPicked] = useState<string | null>(null), [right, setRight] = useState(0);
  const { over, finish, end } = useFinish(done);
  const r = rounds[Math.min(at, rounds.length - 1)];
  const guess = (team: string) => { if (picked) return; setPicked(team); if (team === r.team) setRight(n => n + 1); };
  const next = () => { if (at + 1 >= rounds.length) finish(); else { setAt(at + 1); setPicked(null); } };
  if (over) return <div className="kg-wg kg-team">
    <div className="kg-wg-side kg-team-all">{rounds.map(each => <div key={each.who.name + each.team} className="kg-team-sum"><Found who={each.who} /><b>{each.team}</b></div>)}</div>
    {end(`${right} of ${rounds.length} right`)}
  </div>;
  return <div className="kg-wg kg-team">
    <p className="kg-team-n">Classmate {at + 1} of {rounds.length}</p>
    <div className="kg-team-row">
      <div className="kg-team-who">
        {/* eslint-disable-next-line @next/next/no-img-element -- animal faces from public/animals */}
        <img src={r.who.face} alt="" /><b>{r.who.name}</b>{r.who.role && <span>{r.who.role}</span>}
      </div>
      <div className="kg-team-opts" role="group" aria-label="Teams">
        {r.options.map(team => <button type="button" key={team} className="kg-team-t" aria-pressed={picked === team}
          data-right={picked ? team === r.team || undefined : undefined} data-wrong={picked === team && team !== r.team || undefined} onClick={() => guess(team)}>
          <span className="kg-disp">{team}</span>
          {picked && team === r.team && r.mates.length > 0 && <small className="kg-team-mates">
            {/* eslint-disable-next-line @next/next/no-img-element -- animal faces from public/animals */}
            {r.mates.map(m => <img key={m.name + m.face} src={m.face} alt="" />)}Also {r.mates.map(m => m.name).join(', ')}
          </small>}
        </button>)}
      </div>
    </div>
    {picked && <div className="kg-bts"><button type="button" className="kg-btn" onClick={next}>{at + 1 < rounds.length ? 'Next' : 'See how you did'}</button></div>}
  </div>;
}
