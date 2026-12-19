'use client';

import { useState, useTransition } from 'react';

// "Nudge the group" (openspec tool-members, design D6): one reminder to everyone who has not answered, at most once a day
// each, never saying who pressed. Any member may press it; the line after says what happened.
export function NudgeButton({ nudge, className = 'lp-btn' }: { nudge: () => Promise<{ reminded: number } | { error: string }>; className?: string }) {
  const [said, setSaid] = useState('');
  const [busy, start] = useTransition();
  return <span className="ans-nudge">
    <button type="button" className={className} disabled={busy || Boolean(said)} onClick={() => start(async () => {
      const done = await nudge();
      setSaid('error' in done ? done.error : done.reminded ? `Reminded ${done.reminded} ${done.reminded === 1 ? 'person' : 'people'}. Nobody is told who pressed.` : 'Everyone has had a reminder today.');
    })}>Nudge the group</button>
    {said && <span role="status"> {said}</span>}
  </span>;
}
