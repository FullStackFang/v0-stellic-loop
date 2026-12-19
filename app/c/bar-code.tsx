'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BarPass, type BarPassProps } from '@/app/deal/[slug]/bar-pass';
import '@/app/deal/deal.css';
import './bar-code.css';

// A signed-in person who said I'm in to a deal with a code carries it on their main page: one pill on the search line,
// "Your code", that opens the same card the deal's own page shows, over the page. Nothing moves underneath.

export type HeldPass = BarPassProps & { title: string };

export function BarCodePill({ passes }: { passes: HeldPass[] }) {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  const shown = passes.find(pass => pass.slug === open);
  return <>
    {passes.map(pass => <button key={pass.slug} type="button" className="cs-code-pill" aria-haspopup="dialog" aria-expanded={open === pass.slug} aria-label={`Your code for ${pass.title}`} onClick={() => setOpen(pass.slug)}>
      <b>Your code</b>
    </button>)}
    {shown && <div className="cs-code-sheet" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}>
      <div role="dialog" aria-modal="true" aria-label={`Your code for ${shown.title}`}>
        <BarPass {...shown} />
        <div className="cs-code-foot">
          <Link className="dl-b" href={`/deal/${shown.slug}`}>Open {shown.title}</Link>
          <button type="button" className="dl-b" ref={el => el?.focus()} onClick={() => setOpen(null)}>Close</button>
        </div>
      </div>
    </div>}
  </>;
}
