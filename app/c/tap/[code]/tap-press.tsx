'use client';

import { useState, useTransition } from 'react';
import { tapAction } from './actions';
import { TAP_SAYS } from './says';
import { usePressWait } from '@/components/loading/press-wait';

/** The one button that does the step, and "Not now", which leads back without doing anything. */
export function TapPress({ code, label, back, done, joined }: { code: string; label: string; back: string; done: string;
  /** For joining a group: what each outcome says, since asking first is not joining. */
  joined?: Record<'joined' | 'requested' | 'contact_organizer', string> }) {
  const [said, setSaid] = useState<{ ok: boolean; text: string; href?: string } | null>(null), [busy, start] = useTransition();
  usePressWait(busy);
  const press = () => start(async () => {
    const result = await tapAction(code);
    setSaid(!result.done ? { ok: false, text: result.reason === 'refused' ? result.message : TAP_SAYS[result.reason] }
      : result.action === 'group_join' && joined ? { ok: true, text: joined[result.outcome], href: result.outcome === 'joined' ? result.href : undefined } : { ok: true, text: done });
  });
  if (said?.ok) return <>
    <p role="status">{said.text}</p>
    <div className="cs-ns-row">{said.href && <a className="cs-btn go" href={said.href}>Open the group</a>}<a className={`cs-btn${said.href ? '' : ' go'}`} href={back}>Back to this week</a></div>
  </>;
  return <>
    {said && <p role="alert">{said.text}</p>}
    <div className="cs-ns-row">
      <button type="button" className="cs-btn go" disabled={busy} onClick={press}>{label}</button>
      <a className="cs-btn" href={back}>Not now</a>
    </div>
  </>;
}
