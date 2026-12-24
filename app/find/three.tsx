'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { Day, Tonight } from '@/lib/find/tonight';

export type Shown = Omit<Tonight, 'at'> & { when: string };

/** Three things to do, and three more on asking. */
export function Three({ day, items }: { day: Day; items: Shown[] }) {
  const [from, setFrom] = useState(0), three = items.slice(from, from + 3);
  return <>
    <header className="fd-top"><h1>{day === 'tonight' ? 'Tonight' : 'Tomorrow'} in New York</h1>
      <nav aria-label="Day">{(['tonight', 'tomorrow'] as const).map(each => <Link key={each} href={`/find?day=${each}`} aria-current={each === day ? 'page' : undefined} className="cs-btn">{each === 'tonight' ? 'Tonight' : 'Tomorrow'}</Link>)}</nav></header>
    {three.length ? <ul className="fd-three">{three.map(item => <li key={item.url + item.title}>
      {/* The venue's own picture, from its own site. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {item.picture ? <img src={item.picture} alt="" referrerPolicy="no-referrer" /> : <span className="fd-none">{item.kind}</span>}
      <div><b className="fd-when">{item.when}</b><h2>{item.title}</h2><p>{item.place}</p><p>{item.price ?? 'Price on its page'}</p>
        <a className="cs-btn go" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`See ${item.title}`}>See details</a></div></li>)}</ul>
      : <p className="fd-empty">{day === 'tonight' ? 'Nothing more tonight. Try tomorrow.' : 'Nothing found for tomorrow yet.'}</p>}
    {items.length > 3 && <button className="cs-btn fd-more" onClick={() => setFrom(from + 3 < items.length ? from + 3 : 0)}>{from + 3 < items.length ? 'Three more' : 'Back to the first three'}</button>}
  </>;
}
