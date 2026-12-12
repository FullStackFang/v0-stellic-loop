'use client';

import { useState, useTransition } from 'react';
import { consentAction } from './consent-actions';
import { usePressWait } from '@/components/loading/press-wait';

/**
 * The words of the consent and one pill (openspec browser-agent-cross-service, design D12). Connecting does not need it:
 * without it the extension reads and sends nothing new.
 */
export function ConsentButton({ words, agreed: was }: { words: string; agreed: boolean }) {
  const [agreed, setAgreed] = useState(was), [said, setSaid] = useState(''), [busy, start] = useTransition();
  usePressWait(busy);
  const press = (agree: boolean) => start(async () => {
    const got = await consentAction(agree).catch(() => ({ ok: false }));
    if (!got.ok) { setSaid('That did not go through. Try again.'); return; }
    setAgreed(agree);
    setSaid(agree ? 'Done. Open an event you’re going to on Luma and it shows up in Loopd.' : 'Stopped. The extension reads none of your events from now on.');
  });
  return <>
    <p>{words}</p>
    <p role="status">{said}</p>
    <div className="cs-ns-row">
      {agreed
        ? <button type="button" className="cs-btn" disabled={busy} onClick={() => press(false)}>Stop reading my events</button>
        : <button type="button" className="cs-btn go" disabled={busy} onClick={() => press(true)}>Read my events too</button>}
    </div>
  </>;
}
