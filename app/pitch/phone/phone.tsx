'use client';
import { useEffect, useRef, useState } from 'react';
import { CampusBar, CampusScreen } from '@/components/campus/screen';
import { SiteFoot } from '@/components/campus/foot';
import { Rings } from '@/components/LoopGlyphs';
import type { PitchRun } from '@/lib/campus/pitch-run';
import { FACES, priyaScreen, samScreen, sixAm } from '../fixtures';
import { PitchTicket } from '../ticket';

/** What the room has pressed, read once a second while the run is on screen. */
function useLive(reading: boolean) {
  const [live, setLive] = useState<PitchRun | null>(null);
  useEffect(() => {
    if (!reading) return;
    let stop = false;
    const read = async () => { try { const got = await fetch('/c/pitch', { cache: 'no-store' }); if (got.ok && !stop) setLive(await got.json()); } catch { /* the next read tries again */ } };
    void read(); const every = setInterval(read, 1000);
    return () => { stop = true; clearInterval(every); };
  }, [reading]);
  return live;
}

/**
 * Types into the campus screen's own search box, a letter at a time, as a person would. The letters are only drawn; the
 * search is told once, at the end, so the list does not flash through what each part of a word would find.
 */
function typeInto(text: string, at = 0) {
  const box = document.querySelector<HTMLInputElement>('.cs input[type=search]');
  if (!box || box.value === text) return () => {};
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  if (at >= text.length) { set.call(box, text); box.dispatchEvent(new Event('input', { bubbles: true })); return () => {}; }
  const timer = setInterval(() => { at++; set.call(box, text.slice(0, at)); if (at >= text.length) { clearInterval(timer); box.dispatchEvent(new Event('input', { bubbles: true })); } }, 90);
  return () => clearInterval(timer);
}

const TYPED = 'running at 6am';

/** Each screen fades in when it comes; Priya's beats 1 to 4 are one screen she keeps using, so they do not. */
export function PitchPhone() {
  const [beat, setBeat] = useState(1);
  // Presses added by hand on the presenter's screen when the room's wifi fails.
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    const asked = Number(new URLSearchParams(location.search).get('beat'));
    if (asked > 1) setBeat(asked);
    const heard = (event: MessageEvent) => { if (event.origin !== location.origin) return; const { beat: next, extra: more } = event.data ?? {}; if (typeof next === 'number') setBeat(next); if (typeof more === 'number') setExtra(more); };
    addEventListener('message', heard);
    // The presenter's page waits for this before it says the beat: a beat said earlier would not be heard.
    if (parent !== window) parent.postMessage({ ready: true }, location.origin);
    return () => removeEventListener('message', heard);
  }, []);
  return <div key={beat <= 4 ? 'priya' : beat} className="pp-scene"><Beat beat={beat} extra={extra} /></div>;
}

function Beat({ beat, extra }: { beat: number; extra: number }) {
  const read = useLive(beat >= 4);
  const counted: PitchRun | null = beat >= 4 ? (() => {
    const base = read ?? { need: 6, round: 0, faces: [...FACES.ASKED.map(face => face.photo!.slice(9, 11)), '31'], count: 5, on: false, mine: false };
    const count = base.count + extra;
    return { ...base, faces: [...base.faces, ...Array.from({ length: extra }, (_, k) => String(13 + (k * 7) % 35).padStart(2, '0'))], count, on: count >= base.need };
  })() : null;
  // After the live beat the run is on, whatever the room got to: the rest of the story is told from there.
  const live = counted && beat >= 5 && !counted.on ? { ...counted, count: counted.need, on: true } : counted;

  // Beats 2 to 4 are one campus screen: she types, opens the run, says I'm in. It is driven as a person would drive it.
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (beat === 2) return typeInto(TYPED);
    // Reached by jumping ahead: what she typed is there already.
    if (beat === 3 || beat === 4) typeInto(TYPED, TYPED.length);
    const root = shell.current, more = () => root?.querySelector<HTMLButtonElement>('.cs-ev[data-id=run] .cs-more');
    // After the typed words have settled, which close any open panel.
    const later = setTimeout(() => {
      const button = more(), isOpen = button?.getAttribute('aria-expanded') === 'true';
      if ((beat === 3 && !isOpen) || (beat === 4 && isOpen)) button?.click();
    }, 300);
    return () => clearTimeout(later);
  }, [beat]);

  if (beat <= 4) return <div ref={shell} className="pp-phone" data-beat={beat}>
    <CampusScreen screen={priyaScreen(live, beat >= 2)} signInHref="/sign-in" />
  </div>;

  if (beat === 5) return <div className="cs pp-lock"><time>7:42</time><span>Monday, March 2</span>
    <div className="pp-note"><b>Loopd</b><strong>It’s on: Tuesday 6:00, Arts Quad</strong><p>6am run. {Math.max(6, live?.count ?? 6)} going. Coffee from Gimme! after, for all of you.</p></div>
    <div className="pp-note late"><b>Loopd</b><strong>Forming near you: Sunday trail run</strong><p>3 from the 6am run are in. 2 more and it’s on.</p></div></div>;

  const sam = samScreen(), going = Math.max(6, live?.count ?? 6);
  const page = (children: React.ReactNode) => <div className="pp-phone"><div className="cs"><CampusBar screen={sam} on="organizers" signInHref="/sign-in" /><main className="oc">{children}</main></div><SiteFoot home="/c/cornell" /></div>;

  if (beat === 6) return page(<>
    <section className="oc-card oc-ask"><span className="oc-tab">Claim your club</span><h1>Which club is yours?</h1>
      <p>Paste its link from your school’s CampusGroups site. If you are on its officer list, it is yours at once.</p>
      <div className="oc-row"><input readOnly value="cornell.campusgroups.com/running" aria-label="Your club's CampusGroups link" /><button className="cs-btn go">Check</button></div></section>
    <section className="oc-card oc-yes pp-in" role="status"><span className="oc-tab">It is yours</span><h2>Running Club</h2><p>You are on its officer list as President.</p></section></>);

  if (beat === 7) return page(<section className="oc-card"><span className="oc-tab">What members want</span><h2>Running Club</h2><p>What students near this club asked for this month, most first.</p>
    <ul className="oc-list pp-list">{([['6am run, Arts Quad', 'Tuesdays', `It’s on · ${going}`, 'yes'], ['Sunday trail run', 'Cayuga trail', '3 of 5', 'hot'], ['Track workouts', 'Barton Hall', '3 of 6', ''], ['Couch to 5K', 'Beginners', '2 of 6', '']] as const)
      .map(([what, where, count, tone]) => <li key={what}><span><b>{what}</b><small>{where}</small></span><span className={`cs-pill ${tone}`}>{count}</span></li>)}</ul></section>);

  if (beat === 8) return page(<>
    <section className="oc-card"><span className="oc-tab">On without a club</span><div className="pp-one"><PitchTicket ticket={sixAm(live)} act={<button className="cs-btn sm go pp-press">Add to Running Club</button>} /></div></section>
    <section className="oc-card pp-in"><span className="oc-tab">Running Club</span><ul className="oc-list">
      <li><span><b>6am Crew</b><small>Member-run · Tuesdays 6:00</small></span><span className="cs-pill yes">New · {going} going</span></li>
      <li><span><b>Sunday Long Run</b><small>Member-run</small></span><span className="cs-pill">14</span></li>
      <li><span><b>Track Tuesdays</b><small>Member-run</small></span><span className="cs-pill">22</span></li></ul></section></>);

  if (beat === 9) return page(<section className="oc-card"><span className="oc-tab">Members</span><h2>Running Club</h2><p>From who went, not who said maybe.</p>
    <ul className="oc-list pp-list">
      <li><span><b>Regulars</b><small>3 of the last 4 runs</small></span><span className="cs-stack">{FACES.ASKED.map((face, at) => <img key={at} className="cs-face pet" src={face.photo!} alt={face.first} />)}</span><span className="cs-pill yes">31</span></li>
      <li><span><b>Drifting</b><small>Missed the last 3</small></span><span className="cs-pill hot">9</span></li>
      <li><span><b>New this month</b><small>First run with the club</small></span><span className="cs-pill">14</span></li></ul></section>);

  return <div className="cs pp-close"><span className="cs-wm"><Rings />Loopd</span><b>getloopdin.social</b></div>;
}
