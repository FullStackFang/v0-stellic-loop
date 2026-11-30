'use client';
import { useEffect, useState } from 'react';
import type { PitchRun } from '@/lib/campus/pitch-run';

const START: PitchRun = { need: 6, round: 0, faces: ['01', '07', '12', '04', '31'], count: 5, on: false, mine: false };

/** The 6am run on a judge's phone: who is in, how many more, and I'm in. It reads the count once a second. */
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

  const left = Math.max(0, run.need - run.count);
  return <main className="pr">
    <header className="pr-bar"><span className="pr-tile"><img src="/icon.svg" alt="" /></span><b>Loopd</b><span className="pr-pill on">Cornell</span></header>
    <section className="pr-body">
      <h1>{run.on ? 'It’s on' : 'Near you'}</h1>
      <article className={`pr-tk${run.on ? ' on' : ''}`} key={run.on ? 'on' : 'off'}>
        <div className="pr-top">
          <span className={`pr-date${run.on ? ' on' : ''}`}>Tue<b>6:00</b>AM</span>
          <div className="pr-what"><h2>6am run, Arts Quad</h2><span className="pr-tag">@running · 5K easy</span></div>
        </div>
        <div className="pr-faces">{run.faces.slice(0, 14).map((face, i) => <i key={`${face}-${i}`} style={{ backgroundImage: `url(/animals/${face}.png)` }} />)}{run.faces.length > 14 && <em>+{run.faces.length - 14}</em>}</div>
        <div className="pr-stub">
          <span className="pr-seats">{Array.from({ length: Math.max(run.need, run.count) }, (_, i) => <u key={i} className={i < run.count ? '' : 'e'} />)}</span>
          <span className="pr-count">{run.on ? <><b>{run.count} going</b> · Tuesday 6:00, Arts Quad</> : <><b>{run.count} of {run.need}</b> · {left} more and it’s on</>}</span>
        </div>
      </article>
      {run.mine
        ? <div className="pr-act"><span className="pr-pill done">You’re in</span><button className="pr-pill" disabled={busy} onClick={() => press(false)}>Take it back</button></div>
        : <button className="pr-go" disabled={busy} onClick={() => press(true)}>I’m in</button>}
      <p className="pr-note">{run.on ? 'Everyone in gets one text: it’s on. Nobody had to go first.' : 'You only count once it reaches the number, so nobody shows up alone.'}</p>
    </section>
  </main>;
}
