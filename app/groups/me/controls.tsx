'use client';

import { useState, useTransition } from 'react';
import { deleteAction, downloadAction, setGrantAction, type Said } from './actions';

// The pressable parts of My information. Each says what happened in one line beside it.

const Line = ({ said }: { said: Said | null }) => said ? <span className="mi-said" role={said.ok ? 'status' : 'alert'}>{said.message}</span> : null;

/** One field for one group: on, the group's organizers see it; off, they do not, from that moment. */
export function GrantSwitch({ orgId, loopId, field, on, label }: { orgId: string; loopId: string; field: string; on: boolean; label: string }) {
  const [now, setNow] = useState(on), [said, setSaid] = useState<Said | null>(null), [pending, start] = useTransition();
  return <span className="mi-switch-cell">
    <button type="button" role="switch" aria-checked={now} aria-label={label} className="mi-switch" data-on={now || undefined} disabled={pending}
      onClick={() => start(async () => { const answer = await setGrantAction(orgId, loopId, field, !now); setSaid(answer.ok ? null : answer); if (answer.ok) setNow(!now); })} />
    <Line said={said} />
  </span>;
}

export function Download() {
  const [said, setSaid] = useState<Said | null>(null), [pending, start] = useTransition();
  const get = (format: 'json' | 'csv') => start(async () => {
    const answer = await downloadAction(format); setSaid(answer);
    if (!answer.file) return;
    const url = URL.createObjectURL(new Blob([answer.file.body], { type: answer.file.type })), link = document.createElement('a');
    link.href = url; link.download = answer.file.name; link.click(); URL.revokeObjectURL(url);
  });
  return <div className="mi-btns">
    <button type="button" className="mi-pill" disabled={pending} onClick={() => get('json')}>JSON</button>
    <button type="button" className="mi-pill ghost" disabled={pending} onClick={() => get('csv')}>CSV, for a spreadsheet</button>
    <Line said={said} />
  </div>;
}

/** Delete with 30 days to undo, or erase now. Each asks once more in place before it acts. */
export function Delete() {
  const [armed, setArmed] = useState<'later' | 'now' | null>(null), [said, setSaid] = useState<Said | null>(null), [pending, start] = useTransition();
  const go = (now: boolean) => start(async () => { const answer = await deleteAction(now); setSaid(answer); setArmed(null); if (answer.ok) window.setTimeout(() => window.location.assign('/'), 4000); });
  return <div className="mi-btns">
    <button type="button" className="mi-pill on-dark" disabled={pending} onClick={() => armed === 'later' ? go(false) : setArmed('later')}>{armed === 'later' ? 'Confirm: delete my account' : 'Delete my account'}</button>
    <button type="button" className="mi-pill on-dark quiet" disabled={pending} onClick={() => armed === 'now' ? go(true) : setArmed('now')}>{armed === 'now' ? 'Confirm: erase now, no undo' : 'Erase now, no undo'}</button>
    <Line said={said} />
  </div>;
}
