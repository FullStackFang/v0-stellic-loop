'use client';

import { useEffect, useState } from 'react';

// The app's one message for a press that did not work, drawn once over every page (app/layout.tsx), so nothing fails
// with no word. Two things raise it: anything in the app that calls `sayWrong`, and any failure nothing else caught
// (a promise that was refused and never handled: a press whose answer never came, a save the network dropped).
// A page that breaks outright has the error page (spill.tsx); a form that knows what is wrong says so itself.

const PLAIN = 'That did not work. Try again.', STAYS = 7000;
let tell: ((message: string) => void) | null = null;

/** Says, over whatever page is open, that something did not work. */
export function sayWrong(message: string = PLAIN): void { tell?.(message); }

/** A refusal that is no failure: a request that was dropped on purpose, or Next sending the person to another page. */
function quiet(reason: unknown): boolean {
  if (typeof reason !== 'object' || reason === null) return false;
  const { name, digest, message } = reason as { name?: unknown; digest?: unknown; message?: unknown };
  return name === 'AbortError' || typeof digest === 'string' && digest.startsWith('NEXT_') || typeof message === 'string' && message.startsWith('NEXT_');
}

export function Mishap() {
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    tell = setSaid;
    const lost = (event: PromiseRejectionEvent) => {
      if (quiet(event.reason)) return;
      setSaid(PLAIN);
      // One line to the server's log, as the error page does, so it can be found (app/api/errors).
      const message = event.reason instanceof Error ? event.reason.message : String(event.reason);
      void fetch('/api/errors', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'press', path: location.pathname, message }) }).catch(() => {});
    };
    window.addEventListener('unhandledrejection', lost);
    return () => { window.removeEventListener('unhandledrejection', lost); if (tell === setSaid) tell = null; };
  }, []);
  useEffect(() => {
    if (!said) return;
    const over = setTimeout(() => setSaid(null), STAYS);
    return () => clearTimeout(over);
  }, [said]);
  return said && <div className="mishap" role="alert"><span>{said}</span><button type="button" onClick={() => setSaid(null)}>Close</button></div>;
}
