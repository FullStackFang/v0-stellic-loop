'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { pledgeAction, type Said } from './actions';

function Press({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="dl-go" disabled={pending} aria-busy={pending}>{pending ? 'Saving' : label}</button>;
}

/** One box for a Cornell email and the I'm in button; a refusal comes back as words under it. */
export function PledgeForm({ slug, label, note }: { slug: string; label: string; note: string }) {
  const [state, submit] = useActionState<Said, FormData>(pledgeAction.bind(null, slug), null);
  return <form action={submit} className="dl-form">
    <label className="dl-email">
      <span>Your Cornell email</span>
      <input type="email" name="email" required autoComplete="email" inputMode="email" placeholder="netid@cornell.edu" maxLength={120} />
    </label>
    <Press label={label} />
    {state?.error ? <p className="dl-said" role="alert">{state.error}</p> : <p className="dl-note">{note}</p>}
  </form>;
}
