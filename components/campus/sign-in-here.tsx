'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DoorSignIn, type School } from './door-sign-in';

/** What the bar's "Sign in" needs to open the sign-in card: the schools it knows, and where signing in lands (the page it was pressed on, unless said). */
export type Door = { schools: School[]; configured: boolean; back?: string };

/**
 * The bar's "Sign in": the app's one way in from any page. The sign-in card opens over the page it was pressed on, and
 * Close, Escape or a press outside puts it away. Nothing of the card loads until it is pressed. A page with its own
 * card for who someone is (a poll a guest can answer, app/when/[id]/grid.tsx) answers the press and opens that instead.
 * Something else on the page can open it too, with a 'loopd:sign-in' event (the Conga game's "Sign in to go on the board").
 */
export function SignInHere({ schools, configured, back, quiet = false }: Door & { /** On a shared event's page: an outlined pill, so the page's own button stays the one filled. */ quiet?: boolean }) {
  // The card is drawn at the top of the page it was pressed on (`over`), not inside the bar: a bar that is blurred or
  // moved would hold a card of its own to its own small box.
  const [over, setOver] = useState<Element | null>(null), here = usePathname(), button = useRef<HTMLButtonElement>(null), open = over !== null;
  const ask = () => setOver(button.current?.closest('.cs') ?? document.body), shut = () => setOver(null);
  useEffect(() => {
    const asked = () => setOver(button.current?.closest('.cs') ?? document.body);
    window.addEventListener('loopd:sign-in', asked);
    return () => window.removeEventListener('loopd:sign-in', asked);
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOver(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  return <>
    <button ref={button} type="button" className={`cs-btn sm${quiet ? '' : ' go'}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => { if (window.dispatchEvent(new CustomEvent('loopd:who', { cancelable: true }))) ask(); }}>Sign in</button>
    {over && createPortal(<div className="cs-over" role="dialog" aria-modal="true" aria-label="Sign in" onClick={event => { if (event.target === event.currentTarget) shut(); }}>
      <div className="cs-over-card"><button type="button" className="cs-btn sm cs-over-x" onClick={shut}>Close</button>
        <DoorSignIn schools={schools} routing="hash" configured={configured} back={back ?? here ?? undefined} /></div>
    </div>, over)}
  </>;
}
