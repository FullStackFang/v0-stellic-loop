'use client';

import { Act, Press } from '@/app/book/act';
import { pledgeAction } from './actions';

/** One field for a Cornell email and the I'm in button; a refusal comes back as words under it. */
export function PledgeForm({ slug, label }: { slug: string; label: string }) {
  return <Act action={pledgeAction.bind(null, slug)} className="dl-form">
    <label className="dl-f"><span>Your Cornell email</span>
      <input type="email" name="email" required autoComplete="email" inputMode="email" placeholder="netid@cornell.edu" maxLength={120} /></label>
    <Press className="dl-btn">{label}</Press>
  </Act>;
}
