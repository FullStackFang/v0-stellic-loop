'use client';

import { useActionState } from 'react';
import { joinClubAction } from './club-actions';

/** The "Join the club" pill, for a classmate on an official club's list. `label` is the pill's words. */
export function JoinClub({ namespace, label = 'Join the club' }: { namespace: string; label?: string }) {
  const [said, join, busy] = useActionState(joinClubAction.bind(null, namespace), null);
  return <form action={join} className="ck-join">
    <button className="ck-go" disabled={busy} aria-busy={busy}>{busy ? 'Joining…' : label}</button>
    {said && <span role="alert">{said}</span>}
  </form>;
}
