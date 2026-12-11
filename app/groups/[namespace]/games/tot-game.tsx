'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Share, Split, TotCard } from '@/lib/games/this-or-that';

// This or that on the Puzzle box board (openspec club-games-nyt D5): the question as a serif line, two big rounded tiles,
// pick one (again to change it) and Submit, or Skip. After Submit both tiles fill from the bottom to the class split with
// your side still dark; under five picks it says "Too few answers yet". When today's are done the page is drawn again.

type Answer = (questionId: string, side: 'left' | 'right' | 'skip') => Promise<{ split: Split; done: boolean }>;

const shown = (share: Share) => share === 'few' ? 'a few' : `${share}%`;
const height = (share: Share) => share === 'few' ? 8 : share;

export function TotGame({ cards, answered, answer }: { cards: TotCard[]; answered: number; answer: Answer }) {
  const router = useRouter();
  const [i, setI] = useState(0), [pick, setPick] = useState<'left' | 'right' | null>(null);
  const [after, setAfter] = useState<{ split: Split; done: boolean } | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const card = cards[i], total = answered + cards.length, at = answered + i;
  if (!card) return null;
  const send = async (side: 'left' | 'right' | 'skip') => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try {
      const got = await answer(card.id, side);
      if (side === 'skip') next(got.done); else setAfter(got);
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  function next(done: boolean) {
    if (done || i + 1 >= cards.length) { router.refresh(); return; }
    setI(i + 1); setPick(null); setAfter(null);
  }
  const tile = (side: 'left' | 'right') => {
    const share = after?.split ? after.split[side] : null;
    return <button type="button" key={`${card.id}-${side}`} className="kg-tl kg-big" aria-pressed={pick === side} disabled={!!after}
      onClick={() => { if (!after && !busy) setPick(side); }}>
      <span className="kg-fill" style={{ height: share === null ? 0 : `${height(share)}%` }} />
      <span>{card[side]}</span>
      {share !== null && <span className="kg-pct">{shown(share)}{pick === side ? ' · you' : ''}</span>}
    </button>;
  };
  return <>
    <p className="kg-q">{card.words}</p>
    <div className="kg-tiles">{tile('left')}{tile('right')}</div>
    <div className="kg-left" aria-label={`Question ${at + 1} of ${total}`}>Question {at + 1} of {total}
      {Array.from({ length: total }, (_, k) => <i key={k} data-off={k > at || undefined} />)}</div>
    <div className="kg-bts">
      {after ? <button type="button" className="kg-btn" onClick={() => next(after.done)}>{after.done || i + 1 >= cards.length ? 'Done' : 'Next'}</button> : <>
        <button type="button" className="kg-btn kg-out" disabled={busy} onClick={() => send('skip')}>Skip</button>
        <button type="button" className="kg-btn" disabled={!pick || busy} onClick={() => pick && send(pick)}>Submit</button>
      </>}
    </div>
    <p className="kg-said" role={failed ? 'alert' : 'status'}>{failed ? 'Not saved. Try again.' : after && !after.split ? 'Too few answers yet' : after ? `${after.split!.n} classmates answered` : ''}</p>
  </>;
}
