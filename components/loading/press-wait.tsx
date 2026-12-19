'use client';

import { useEffect, useState } from 'react';
import { SeatsSmall, useShown } from './seats';

/** How long a pressed link holds the small one when the address never changes (a download, a page that will not come). */
const GIVE_UP = 8000;

type Spot = { x: number; y: number };
const corner = (box: DOMRect): Spot => ({ x: Math.min(innerWidth - 22, Math.max(4, box.right - 11)), y: Math.min(innerHeight - 22, Math.max(4, box.top - 9)) });
// The button last pressed, and how PressWait is told of a press that is answered without a change of address.
let last: { button: Element; at: number } | null = null, tell: ((spot: Spot | null) => void) | null = null;

/**
 * For a press answered on the same page (a server action): holds the small one on the corner of the button that was
 * pressed until the function it answers is called. A fast answer shows nothing. Where no button is known it does nothing.
 */
export function holdPress(): () => void {
  if (typeof document === 'undefined') return () => {};
  // The button that was pressed; or the one in focus; or, for a form sent with Enter from one of its fields, the form's own button.
  const focus = document.activeElement;
  const button = last && Date.now() - last.at < 1000 ? last.button : focus?.closest('button') ?? focus?.closest('form')?.querySelector('button[type="submit"], button:not([type])') ?? null;
  const box = button?.getBoundingClientRect();
  if (!box?.width || !tell) return () => {};
  const mine = tell;
  mine(corner(box));
  return () => mine(null);
}

/**
 * The same for a button whose wait is a flag (a transition, a form that is being sent): while the flag is on, the small
 * one is held on the corner of the button that was pressed, as on a link of the top bar. Every waiting button in the
 * app shows its wait this way, so the button keeps its words and its width.
 */
export function usePressWait(on: boolean) {
  useEffect(() => { if (on) return holdPress(); }, [on]);
}

/**
 * The app's one sign that a link was pressed and its page is on the way (openspec loop-loading-seats). A pressed link
 * says at once that a page is waiting, as the page's own loading state will, so the app's one ticket (fresh-wait.tsx)
 * comes for the press and stays, unbroken, until the page has come. It used to hold the small one on the link first and
 * the ticket came after it: two loaders for one press. The link carries `data-going` for a pressed look of its own. A
 * link that holds its own (the top bar's, link-wait.tsx) is left to it, and so is one that brings no page: a file
 * (`download`), or a link that is answered where it stands (`data-stay`: it opens a card). It ends when the address changes, which is when
 * the next page or its loading state takes over. The small one is still held here for a pressed button (holdPress).
 */
export function PressWait() {
  const [going, setGoing] = useState(false);
  // A held press keeps its place after the answer, so the small one can stay its shortest time and not jump.
  const [held, setHeld] = useState<{ spot: Spot; on: boolean } | null>(null), holding = useShown(!!held?.on);
  useEffect(() => {
    const note = (event: MouseEvent) => { const button = event.target instanceof Element ? event.target.closest('button') : null; if (button) last = { button, at: Date.now() }; };
    const told = (spot: Spot | null) => setHeld(was => spot ? { spot, on: true } : was && { ...was, on: false });
    tell = told;
    document.addEventListener('click', note, true);
    return () => { document.removeEventListener('click', note, true); if (tell === told) tell = null; };
  }, []);
  useEffect(() => {
    let link: HTMLAnchorElement | null = null, watch = 0, limit = 0;
    const done = () => { link?.removeAttribute('data-going'); link = null; clearInterval(watch); clearTimeout(limit); setGoing(false); };
    const press = (event: MouseEvent) => {
      const hit = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!hit || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (hit.target && hit.target !== '_self' || hit.hasAttribute('download') || hit.hasAttribute('data-stay') || hit.querySelector('.seats-linkwait')) return;
      const to = new URL(hit.href, location.href), from = location.href;
      if (to.origin !== location.origin || to.pathname + to.search === location.pathname + location.search) return;
      done();
      link = hit; hit.setAttribute('data-going', '');
      setGoing(true);
      watch = window.setInterval(() => { if (location.href !== from) done(); }, 80);
      limit = window.setTimeout(done, GIVE_UP);
    };
    document.addEventListener('click', press);
    window.addEventListener('pageshow', done);
    return () => { document.removeEventListener('click', press); window.removeEventListener('pageshow', done); done(); };
  }, []);
  const spot = holding ? held?.spot : null;
  return <>{going && <span hidden data-seats-wait="page" />}
    {spot && <span className="seats-press" style={{ left: spot.x, top: spot.y }} aria-hidden="true"><SeatsSmall plate size={18} /></span>}</>;
}
