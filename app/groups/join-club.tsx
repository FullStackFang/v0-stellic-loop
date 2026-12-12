'use client';

import { useActionState } from 'react';
import { joinClubAction } from './club-actions';
import { usePressWait } from '@/components/loading/press-wait';

/** The "Join the club" pill, for a classmate on an official club's list. `label` is the pill's words. */
export function JoinClub({ namespace, label = 'Join the club' }: { namespace: string; label?: string }) {
  const [said, join, busy] = useActionState(joinClubAction.bind(null, namespace), null);
  usePressWait(busy);
  return <form action={join} className="ck-join">
    <button className="ck-go" disabled={busy} aria-busy={busy}>{label}</button>
    {said && <span role="alert">{said}</span>}
  </form>;
}
