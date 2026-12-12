'use client';

import { useState } from 'react';
import { Act, Press } from '@/app/book/act';
import { pledgeAction } from './actions';

/** One field for an email (a Cornell one, unless the deal is open to anyone) and the I'm in button; a refusal comes back as words under it. */
export function PledgeForm({ slug, label, anyone = false, hint, via }: { slug: string; label: string; anyone?: boolean; /** The signed-in account's email, to start the field with. */ hint?: string | null; /** How the visit came (?via=qr), kept with the I'm in. */ via?: string | null }) {
  return <Act action={pledgeAction.bind(null, slug)} className="dl-form">
    <label className="dl-f"><span>{anyone ? 'Your email' : 'Your Cornell email'}</span>
      <input type="email" name="email" required autoComplete="email" inputMode="email" placeholder={anyone ? 'Your email · Cornell if you have one' : 'netid@cornell.edu'} defaultValue={hint ?? undefined} maxLength={120} /></label>
    {via && <input type="hidden" name="via" value={via} />}
    <Press className="dl-btn">{label}</Press>
  </Act>;
}

/** Once in: the page's link, for the group. The phone's own share sheet where there is one, else the link is copied. */
export function SendLink({ text, url }: { text: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const send = () => {
    const whole = new URL(url, location.href).href;
    if (navigator.share) navigator.share({ text, url: whole }).catch(() => {});
    else navigator.clipboard?.writeText(whole).then(() => setCopied(true), () => {});
  };
  return <button type="button" className="dl-b" onClick={send}>{copied ? 'Link copied' : 'Send to your group'}</button>;
}
