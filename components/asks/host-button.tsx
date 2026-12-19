'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

// "I'll host" on a suggested session (openspec tool-members, spec my-groups): the first member to offer hosts it, and
// Open now stops saying it needs a host.
export function HostButton({ host }: { host: () => Promise<{ host: boolean } | { error: string }> }) {
  const router = useRouter();
  const [said, setSaid] = useState('');
  const [busy, start] = useTransition();
  return <p className="ans-nudge">
    <span>Needs a host. </span>
    <button type="button" className="lp-btn" disabled={busy || Boolean(said)} onClick={() => start(async () => {
      const done = await host();
      setSaid('error' in done ? done.error : done.host ? 'You’re hosting it.' : 'Someone offered first.');
      // An offer that was taken comes back with the page already drawn again; one that was refused does not.
      if ('error' in done) router.refresh();
    })}>I’ll host</button>
    {said && <span role="status"> {said}</span>}
  </p>;
}
