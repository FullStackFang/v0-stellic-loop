'use client';
import { useEffect, useState } from 'react';
import { TopBar } from '@/components/campus/top-bar';
import type { PitchRun } from '@/lib/campus/pitch-run';
import { sixAm } from '@/app/pitch/fixtures';
import { PitchTicket } from '@/app/pitch/ticket';

const START: PitchRun = { need: 6, round: 0, faces: ['01', '07', '12', '04', '31'], count: 5, on: false, mine: false };

/** The 6am run on a judge's phone, as the campus screen draws it: who is in, how many more, and I'm in. It reads the count once a second. */
export function RunCount() {
  const [run, setRun] = useState<PitchRun>(START);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop = false;
    const read = async () => {
      if (document.hidden) return;
      try { const got = await fetch('/c/pitch', { cache: 'no-store' }); if (got.ok && !stop) setRun(await got.json()); } catch { /* the next read tries again */ }
    };
    void read();
    const every = setInterval(read, 1000);
    return () => { stop = true; clearInterval(every); };
  }, []);

  async function press(inNow: boolean) {
    setBusy(true);
    try {
      const got = await fetch('/c/pitch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ in: inNow }) });
      if (got.ok) setRun(await got.json());
    } finally { setBusy(false); }
  }

  const act = run.mine
    ? <><span className="cs-pill hot">You’re in</span><button className="cs-btn sm" disabled={busy} onClick={() => press(false)}>Take it back</button></>
    : <button className="cs-btn sm go" disabled={busy} aria-busy={busy} onClick={() => press(true)}>I’m in</button>;
  return <div className="cs pr">
    <TopBar home="/c/cornell" account={null} />
    <main className="pr-body">
      <PitchTicket key={run.on ? 'on' : 'off'} ticket={sixAm(run)} act={act} />
      <p className="pr-note">{run.on ? 'Everyone in gets one text: it’s on. Nobody had to go first.' : 'You only count once it reaches the number, so nobody shows up alone.'}</p>
    </main>
  </div>;
}
