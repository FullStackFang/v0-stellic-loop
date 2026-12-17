'use client';

import { useActionState, useState, useTransition } from 'react';
import { clubPreviewAction, joinClubAction } from './club-actions';
import { usePressWait } from '@/components/loading/press-wait';
import { WhatTheyWillSee } from '@/components/people/what-they-see';
import type { JoinPreview } from '@/lib/people/grants';

/**
 * The "Join the club" pill, for a classmate on an official club's list. `label` is the pill's words. The first press
 * shows what the club will see (openspec member-control); joining from there records the classmate's choices.
 */
export function JoinClub({ namespace, label = 'Join the club' }: { namespace: string; label?: string }) {
  const [said, join, busy] = useActionState(joinClubAction.bind(null, namespace), null);
  const [preview, setPreview] = useState<JoinPreview | null | undefined>(undefined), [loading, load] = useTransition();
  usePressWait(busy || loading);
  if (preview === undefined) return <div className="ck-join">
    <button type="button" className="ck-go" disabled={loading} aria-busy={loading} onClick={() => load(async () => setPreview(await clubPreviewAction(namespace)))}>{label}</button>
  </div>;
  return <form action={join} className="ck-join">
    {preview && <><input type="hidden" name="choices" value="1" /><WhatTheyWillSee preview={preview} /></>}
    <button className="ck-go" disabled={busy} aria-busy={busy}>{preview ? `Join ${preview.group}` : label}</button>
    {said && <span role="alert">{said}</span>}
  </form>;
}
