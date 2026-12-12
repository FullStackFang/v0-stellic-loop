'use client';

import { useState, useTransition } from 'react';
import { removeMeAction } from './actions';
import { usePressWait } from '@/components/loading/press-wait';

/**
 * One box for the person's own Luma profile link, and one pill. Only inline elements: the legal sheet sets each part's
 * wording in a paragraph, where a form may not stand.
 */
export function RemoveForm() {
  const [profile, setProfile] = useState(''), [said, setSaid] = useState(''), [busy, start] = useTransition();
  usePressWait(busy);
  const remove = () => { if (profile.trim()) start(async () => setSaid((await removeMeAction(profile).catch(() => ({ said: 'That did not go through. Try again.' }))).said)); };
  return <span className="cs-lg-remove">
    <label>Your Luma profile link <input type="url" value={profile} onChange={event => setProfile(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') remove(); }} placeholder="https://luma.com/user/usr-…" /></label>
    <button type="button" disabled={busy || !profile.trim()} onClick={remove}>Remove me</button>
    <span role="status">{said}</span>
  </span>;
}
