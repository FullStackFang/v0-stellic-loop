'use client';

import { useEffect, useRef, useState } from 'react';
import { WAIT } from '@/components/loading/fresh-wait';

/** A game that never says its ground is drawn is not waited on for ever (as components/loading/frame-wait.tsx). */
const GIVE_UP_MS = 8000;

/**
 * The game, full-screen under the bar and the foot. It says when a round is on and when its first or last card is up
 * ({ conga: 'playing' | 'stopped' }), and the bar and foot slide away or back (conga.css); 'signin' opens the bar's
 * sign-in card (components/campus/sign-in-here.tsx). Only this page's own frame is listened to.
 * Until it says its ground is drawn ('ready') the page is still waiting, so the app's one ticket stays up
 * (components/loading/fresh-wait.tsx) and the game is seen once, whole.
 */
export function CongaFrame({ src }: { src: string }) {
  const frame = useRef<HTMLIFrameElement>(null), [here, setHere] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const heard = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== location.origin) return;
      const said = (event.data as { conga?: unknown } | null)?.conga;
      if (said === 'ready') setHere(true);
      if (said === 'playing' || said === 'stopped') root.classList.toggle('cg-playing', said === 'playing');
      if (said === 'signin') window.dispatchEvent(new CustomEvent('loopd:sign-in'));
    };
    window.addEventListener('message', heard);
    // The game is asked for here and not in the page as it is sent. This part of the page arrives after the first and is
    // moved into place by the browser, and a frame that is moved loads again: the game started, then started over.
    if (frame.current && !frame.current.getAttribute('src')) frame.current.src = src;
    // Where it was already there and drawn before this was listening, it is asked, and says so again.
    else frame.current?.contentWindow?.postMessage({ conga: 'ready?' }, location.origin);
    const late = setTimeout(() => setHere(true), GIVE_UP_MS);
    return () => { window.removeEventListener('message', heard); clearTimeout(late); root.classList.remove('cg-playing'); };
  }, [src]);
  // The keys (Space to dash, P to pause) go to the game from the start.
  return <>
    {!here && <div className="seats-page" {...WAIT} />}
    <iframe ref={frame} className="cg-frame" data-here={here || undefined} title="Conga" onLoad={() => frame.current?.focus()} />
  </>;
}
