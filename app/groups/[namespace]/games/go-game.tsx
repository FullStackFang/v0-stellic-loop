'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { GoReply } from '@/lib/games/would-you-go';

// Would you go on a Puzzle box card (openspec club-games-nyt D6): a classmate's want in its own words, with its tags,
// place and time when it has them and how many are in. Never who posted it. I'm in joins the want; Maybe and Not for me
// are only kept. After answering, "n in" shows the count now.

export type GoView = { id: string; title: string; tags: string[]; when: string | null; place: string | null; count: number };
type Answer = (questionId: string, reply: GoReply) => Promise<{ count: number; done: boolean }>;

const SAID: Record<GoReply, string> = { in: 'You’re in. Check your plans for when it’s on.', maybe: 'Kept as a maybe.', no: 'Not for you. Noted.' };

export function GoGame({ cards, answered, answer }: { cards: GoView[]; answered: number; answer: Answer }) {
  const router = useRouter();
  const [i, setI] = useState(0), [after, setAfter] = useState<{ reply: GoReply; count: number; done: boolean } | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const card = cards[i], total = answered + cards.length, at = answered + i;
  if (!card) return null;
  const send = async (reply: GoReply) => {
    if (busy || after) return;
    setBusy(true); setFailed(false);
    try { const got = await answer(card.id, reply); setAfter({ reply, ...got }); } catch { setFailed(true); } finally { setBusy(false); }
  };
  const next = () => {
    if (!after || after.done || i + 1 >= cards.length) { router.refresh(); return; }
    setI(i + 1); setAfter(null);
  };
  const count = after?.count ?? card.count;
  return <>
    <p className="kg-q">Would you go?</p>
    <article key={card.id} className="kg-want">
      <h2>{card.title}</h2>
      {(card.tags.length > 0 || card.when || card.place) && <div className="kg-tags">
        {card.when && <span>{card.when}</span>}{card.place && <span>{card.place}</span>}{card.tags.slice(0, 3).map(tag => <span key={tag}>@{tag}</span>)}
      </div>}
      <span className="kg-in">{count} in</span>
    </article>
    <div className="kg-left" aria-label={`Plan ${at + 1} of ${total}`}>Plan {at + 1} of {total}
      {Array.from({ length: total }, (_, k) => <i key={k} data-off={k > at || undefined} />)}</div>
    {after ? <div className="kg-bts"><button type="button" className="kg-btn" onClick={next}>{after.done || i + 1 >= cards.length ? 'Done' : 'Next'}</button></div>
      : <div className="kg-go-bts">
        <button type="button" className="kg-btn kg-out" disabled={busy} onClick={() => send('no')}>Not for me</button>
        <button type="button" className="kg-btn kg-out" disabled={busy} onClick={() => send('maybe')}>Maybe</button>
        <button type="button" className="kg-btn" disabled={busy} onClick={() => send('in')}>I’m in</button>
      </div>}
    <p className="kg-said" role={failed ? 'alert' : 'status'}>{failed ? 'Not saved. Try again.' : after ? SAID[after.reply] : ''}</p>
  </>;
}
