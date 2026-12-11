'use client';

import { useState, useTransition } from 'react';
import { holdPress } from '@/components/loading/press-wait';
import type { SoonRow, SoonState } from '@/lib/campus/soon';

// The Coming soon list (public/demo/mockups-coming-soon.html), in the campus look. People see what is being built,
// what is next and what shipped, and say which they want. The admin has a second face of the same list, "Manage":
// every line, the private ones too, each moved between the four states, and one row to add a line.

type Said = { error?: string };
export type SoonActions = { want: (id: string) => Promise<Said>; add: (name: string, line: string) => Promise<Said>; move: (id: string, state: string) => Promise<Said>; drop: (id: string) => Promise<Said> };
const WORD: Record<SoonState, string> = { private: 'Only you', soon: 'Next', building: 'Building', shipped: 'Just shipped' };
const SHORT: Record<SoonState, string> = { ...WORD, shipped: 'Shipped' };
const FILTERS = [['all', 'All'], ['building', 'Building'], ['soon', 'Next'], ['shipped', 'Just shipped']] as const;

export function SoonList({ rows, admin, signIn, actions }: { rows: SoonRow[]; admin: boolean; /** Where a signed-out press on "I want this" goes; null when signed in. */ signIn: string | null; actions: SoonActions }) {
  const [face, setFace] = useState<'people' | 'manage'>('people'), [filter, setFilter] = useState<typeof FILTERS[number][0]>('all');
  const [error, setError] = useState(''), [pending, start] = useTransition();
  const [name, setName] = useState(''), [line, setLine] = useState(''), [armed, setArmed] = useState<string | null>(null);
  // One step at a time; a slow answer shows the app's small loader on the pill pressed.
  const go = (step: () => Promise<Said>, then?: () => void) => { const release = holdPress(); setError('');
    start(async () => { try { const said = await step(); if (said.error) setError(said.error); else then?.(); } finally { release(); } }); };
  const shown = rows.filter(each => each.state !== 'private' && (filter === 'all' || each.state === filter));

  return <>
    <div className="cs-soon-top"><h1 className="cs-soon-head">Coming soon</h1>
      <p className="cs-soon-say">{face === 'manage' ? 'One list. Each line is shown to people, or kept to you.' : 'What we are building next. Tell us what you want first.'}</p>
      {admin && <span className="cs-soon-seg" role="group" aria-label="Which list">{(['people', 'manage'] as const).map(each => <button key={each} type="button" aria-pressed={face === each} onClick={() => setFace(each)}>{each === 'people' ? 'What people see' : 'Manage'}</button>)}</span>}
      {face === 'people' && <span className="cs-soon-filters" role="group" aria-label="Show">{FILTERS.map(([key, word]) => <button key={key} type="button" className="cs-btn sm" aria-pressed={filter === key} onClick={() => setFilter(key)}>{word}</button>)}</span>}</div>

    {face === 'manage' && <form className="cs-soon-add" onSubmit={event => { event.preventDefault(); go(() => actions.add(name, line), () => { setName(''); setLine(''); }); }}>
      <input value={name} onChange={event => setName(event.target.value)} placeholder="A feature, e.g. Split a bill" aria-label="The feature's name" maxLength={60} required disabled={pending} />
      <input value={line} onChange={event => setLine(event.target.value)} placeholder="One line people will read" aria-label="One line about it" maxLength={140} disabled={pending} />
      <button className="cs-btn go" disabled={pending}>Add</button></form>}
    <p className="cs-soon-err" role="alert">{error}</p>

    {face === 'people'
      ? <ul className="cs-soon-list">{shown.map(each => <li key={each.id} className="cs-soon-row" data-s={each.state}>
          <span className="cs-soon-state">{WORD[each.state]}</span>
          <div className="cs-soon-what"><h2>{each.name}</h2><p>{each.line}</p></div>
          {each.state === 'shipped' ? each.link && <a className="cs-btn" href={each.link}>Try it</a>
            : signIn ? <a className="cs-btn cs-soon-want" href={signIn}>I want this<i>{each.wants}</i></a>
            : <button type="button" className="cs-btn cs-soon-want" aria-pressed={each.mine} disabled={pending} onClick={() => go(() => actions.want(each.id))}>{each.mine ? 'You want this' : 'I want this'}<i>{each.wants}</i></button>}
        </li>)}
        {!shown.length && <li className="cs-soon-row cs-soon-none"><div className="cs-soon-what"><h2>Nothing here yet</h2><p>{rows.length ? 'Nothing stands here right now. Try All.' : 'The list is on its way.'}</p></div></li>}</ul>
      : <ul className="cs-soon-list">{rows.map(each => <li key={each.id} className="cs-soon-row manage" data-s={each.state}>
          <div className="cs-soon-what"><h2>{each.name}</h2><p>{each.line || 'No line yet'}</p></div>
          <span className="cs-soon-tally">{each.state === 'private' ? 'Not shown' : `${each.wants} want it`}</span>
          <span className="cs-soon-seg" role="group" aria-label={`Where ${each.name} stands`}>{(Object.keys(SHORT) as SoonState[]).map(state => <button key={state} type="button" aria-pressed={each.state === state} disabled={pending} onClick={() => each.state !== state && go(() => actions.move(each.id, state))}>{SHORT[state]}</button>)}</span>
          {/* Removing takes the line and its count for good, so the pill is pressed twice. */}
          {armed === each.id ? <button type="button" className="cs-btn sm cs-soon-drop" data-armed disabled={pending} onBlur={() => setArmed(null)} onClick={() => { setArmed(null); go(() => actions.drop(each.id)); }}>Remove for good</button>
            : <button type="button" className="cs-btn sm cs-soon-drop" disabled={pending} onClick={() => setArmed(each.id)}>Remove</button>}
        </li>)}</ul>}
  </>;
}
