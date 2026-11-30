'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { CampusBar, CampusScreen } from '@/components/campus/screen';
import { SiteFoot } from '@/components/campus/foot';
import { Rings } from '@/components/LoopGlyphs';
import type { Screen } from '@/lib/campus/view';
import type { PitchRun } from '@/lib/campus/pitch-run';
import { priyaScreen, samScreen, sixAm } from '../fixtures';
import { PitchTicket } from '../ticket';

// The two-sided pitch video (public/demo/pitch-two.html): one phone is Priya, who goes to things; the other is Sam, who
// runs the Running Club. Both are told the same beat, and each plays its own part of it on a timer, so the two line up.
// Every screen is the app's own look; the dues and hand-over screens are drawn for the demo, from made-up data.

export type Side = 'a' | 'o';
const TYPED = 'running at 6am';
const RUN = { asked: ['01', '07', '12', '04'], sixth: '20' };
const five: PitchRun = { need: 6, round: 1, faces: [...RUN.asked, '31'], count: 5, on: false, mine: true };
const six: PitchRun = { ...five, faces: [...five.faces, RUN.sixth], count: 6, on: true };
/** When, in beat 3, the sixth person says I'm in: both phones change at that moment. */
const ON_AT = 2600;
/** How much slower than first cut each beat's steps play: the room needs time to read. */
const PACE = 1.35;

/** The large tap circle drawn over a control, for people at the back of the room. It only draws; the beat changes the screen. */
function tap(selector: string) {
  const el = document.querySelector(selector);
  if (!el) return Promise.resolve();
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, ease = 'cubic-bezier(.16,1,.3,1)';
  const dot = document.createElement('div'); dot.className = 'pt-tap'; dot.appendChild(document.createElement('i'));
  document.documentElement.appendChild(dot);
  const at = (s: number) => `translate(${x}px,${y}px) scale(${s})`;
  return dot.animate([{ transform: `translate(${x + 56}px,${y + 100}px) scale(1.1)`, opacity: 0 }, { transform: at(1), opacity: 1 }], { duration: 460, easing: ease, fill: 'forwards' }).finished.then(() => {
    dot.animate([{ transform: at(1) }, { transform: at(0.78) }, { transform: at(1) }], { duration: 260, easing: 'ease-out', fill: 'forwards' });
    dot.firstElementChild!.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(2)', opacity: 0 }], { duration: 520, easing: ease });
    dot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 420, fill: 'forwards' }).finished.then(() => dot.remove());
  });
}

/**
 * Types into the campus screen's search box a letter at a time, only drawing the letters: the search is told on the next
 * beat (all = true), so beat 1 ends on her words and beat 2 is what Loopd found.
 */
function typeInto(text: string, all = false) {
  const box = document.querySelector<HTMLInputElement>('.cs input[type=search]');
  if (!box) return () => {};
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  const tell = () => box.dispatchEvent(new Event('input', { bubbles: true }));
  if (all) { set.call(box, text); tell(); return () => {}; }
  let n = 0;
  const timer = setInterval(() => { n++; set.call(box, text.slice(0, n)); if (n >= text.length) clearInterval(timer); }, 80);
  return () => clearInterval(timer);
}
const more = () => document.querySelector<HTMLButtonElement>('.cs-ev[data-id=run] .cs-more');
const isOpen = () => more()?.getAttribute('aria-expanded') === 'true';

export function PitchTwo({ side, start = 1 }: { side: Side; start?: number }) {
  const [beat, setBeat] = useState(start);
  useEffect(() => {
    const heard = (event: MessageEvent) => { if (event.origin === location.origin && typeof event.data?.beat === 'number') setBeat(event.data.beat); };
    addEventListener('message', heard);
    if (parent !== window) parent.postMessage({ ready: side }, location.origin);
    return () => removeEventListener('message', heard);
  }, [side]);
  // Priya's beats 1 to 3 are one campus screen she keeps using; Sam's beats 3 and 4 are one page. Other beats fade in.
  const scene = side === 'a' && beat <= 3 ? 'a-campus' : side === 'o' && (beat === 3 || beat === 4) ? 'o-formed' : `${side}${beat}`;
  return <div key={scene} className="pp-scene"><Beat side={side} beat={beat} /></div>;
}

function Beat({ side, beat }: { side: Side; beat: number }) {
  // Each beat plays in steps, on a timer from when it came: step 0 is how it opens.
  // A step belongs to the beat it was set in, so a new beat opens at step 0 without being reset.
  const [now, setNow] = useState({ beat, step: 0 });
  const step = now.beat === beat ? now.step : 0;
  useEffect(() => {
    const setStep = (n: number) => setNow({ beat, step: n });
    const timers: number[] = [], later = (ms: number, then: () => unknown) => { timers.push(window.setTimeout(then, ms * PACE)); };
    const s = `${side}${beat}`;
    let stop = () => {};
    if (s === 'a1') { later(500, () => tap('.cs input[type=search]')); later(1300, () => { stop = typeInto(TYPED); }); }
    if (s === 'a2') { typeInto(TYPED, true); later(700, () => tap('.cs-ev[data-id=run] .cs-more').then(() => { if (!isOpen()) more()?.click(); })); }
    if (s === 'a3') {
      later(150, () => { if (isOpen()) more()?.click(); });
      later(700, () => tap('.cs-ev[data-id=run] .cs-btn.go').then(() => setStep(1)));
      later(ON_AT, () => setStep(2));
    }
    if (s === 'o2') later(900, () => setStep(1));
    if (s === 'o3') later(ON_AT, () => setStep(1));
    if (s === 'o4') later(900, () => tap('.pt-add').then(() => later(250, () => setStep(1))));
    if (s === 'a5') later(1500, () => tap('.pt-pay').then(() => setStep(1)));
    if (s === 'o5') { later(1600, () => setStep(1)); later(2600, () => tap('.pt-sheet').then(() => setStep(2))); }
    if (s === 'o6') { later(2000, () => setStep(1)); later(3600, () => tap('.pt-setup').then(() => setStep(2))); }
    if (s === 'a6') later(4300, () => setStep(1));
    if (s === 'o7') later(900, () => tap('.pt-hand').then(() => setStep(1)));
    if (s === 'a7') { later(1700, () => setStep(1)); later(3000, () => tap('.pt-take').then(() => setStep(2))); }
    return () => { timers.forEach(clearTimeout); stop(); };
  }, [side, beat]);

  if (beat >= 8) return <div className="cs pp-close"><span className="cs-wm"><Rings />Loopd</span><b>getloopdin.social</b></div>;
  return side === 'a' ? <Attendee beat={beat} step={step} /> : <Organizer beat={beat} step={step} />;
}

const priya = () => priyaScreen(null, false);
function page(screen: Screen, children: ReactNode, on?: 'organizers') {
  return <div className="pp-phone"><div className="cs"><CampusBar screen={screen} on={on} signInHref="/sign-in" /><main className="oc">{children}</main></div><SiteFoot home="/c/cornell" /></div>;
}
/** The tools a club already uses, each named in its own colour: Loopd reads from them and writes back to them. */
const TOOL = { cg: 'CampusGroups', wa: 'WhatsApp', dc: 'Discord', gs: 'Google Sheets', cal: 'Calendar', gm: 'GroupMe' } as const;
type Tool = keyof typeof TOOL;
const tool = (t: Tool) => <span key={t} className={`pt-tool ${t}`}>{TOOL[t]}</span>;
const face = (n: string, name: string) => <img className="cs-face pet" src={`/animals/${n}.png`} alt={name} />; // eslint-disable-line @next/next/no-img-element

function Attendee({ beat, step }: { beat: number; step: number }) {
  if (beat <= 3) {
    const live = beat < 3 || step === 0 ? null : step === 1 ? five : six;
    return <div className="pp-phone"><CampusScreen screen={priyaScreen(live, beat >= 2 || step > 0)} signInHref="/sign-in" /></div>;
  }
  if (beat === 4) return <div className="cs pp-lock"><time>7:42</time><span>Monday, March 2</span>
    <div className="pp-note"><b><span className="pt-tool wa">WhatsApp</span> Loopd</b><strong>It’s on: Tuesday 6:00, Arts Quad</strong><p>6am run. 6 going. Coffee from Gimme! after, for all of you.</p></div>
    <div className="pp-note" style={{ animationDelay: '1s' }}><b><span className="pt-tool cal">Calendar</span></b><strong>Added: 6am run, Tue 6:00</strong><p>Arts Quad. Invite from Loopd.</p></div>
    <div className="pp-note" style={{ animationDelay: '2.2s' }}><b>Loopd</b><strong>The Running Club added your run</strong><p>It’s the 6am Crew now: every Tuesday at 6:00.</p></div></div>;
  if (beat === 5) return page(priya(), <>
    <section className="oc-card oc-yes"><span className="oc-tab">You’re in the club</span><h2>Running Club</h2><p>6am Crew · every Tuesday 6:00 · 9 going this week</p></section>
    <section className="oc-card"><span className="oc-tab">Spring dues</span><h2>$20 this semester</h2><p>Race entries, and the coffee after runs.</p>
      <div className="oc-row">{step ? <span className="cs-pill yes pt-big pp-in" style={{ animationDelay: '0s' }}>Paid · 19 of 22 in</span> : <button className="cs-btn go pt-pay">Pay $20</button>}</div></section></>);
  if (beat === 6) return page(priya(), <section className="oc-card"><span className="oc-tab">Your runs</span><h2>6am Crew</h2><p>Loopd counts who actually went.</p>
    <ul className="oc-list pp-list">
      <li><span><b>This semester</b><small>8 of 9 Tuesdays</small></span><span className="cs-pill yes">Regular</span></li>
      {step ? <li className="pt-fresh"><span><b>Sunday trail run</b><small>New from the Running Club · 3 of 5</small></span><span className="cs-pill hot">I’m in</span></li> : null}
      <li><span><b>Spring 10K</b><small>Running Club · April 12</small></span><span className="cs-pill">14 going</span></li></ul></section>);
  // Beat 7: Sam hands her the club.
  return page(priya(), step < 1 ? <section className="oc-card"><span className="oc-tab">Running Club</span><h2>Next year</h2><p>Sam is graduating. The club is picking who runs it next.</p></section>
    : step < 2 ? <section className="oc-card oc-ask pp-in" style={{ animationDelay: '0s' }}><span className="oc-tab">Sam handed you the club</span><h2>Running Club</h2>
      <p>3 groups, 84 members, dues and every run’s record are yours now. Nothing to rebuild.</p><div className="oc-row"><button className="cs-btn go pt-take">Take it over</button></div></section>
    : <section className="oc-card oc-yes"><span className="oc-tab">It is yours</span><h2>You run the Running Club</h2><p>From the 6am run you asked for, to the club.</p></section>, 'organizers');
}

function Organizer({ beat, step }: { beat: number; step: number }) {
  const sam = samScreen();
  if (beat <= 2) {
    const climbed = beat === 2 && step > 0;
    const rows: [string, Tool | null, string, string, boolean][] = [
      ['Sunday trail run', 'dc', '3 asked', '', false], ['Track workouts', 'cg', '3 asked', '', false],
      ['6am run, Arts Quad', null, climbed ? '5 asked' : '4 asked', climbed ? 'hot' : '', climbed], ['Couch to 5K', 'wa', '2 asked', '', false]];
    const order = climbed ? [rows[2], rows[0], rows[1], rows[3]] : rows;
    return page(sam, <section className="oc-card"><span className="oc-tab">What members want</span><h2>Running Club</h2><p>Asks from Loopd, CampusGroups and the club’s chats, in one list.</p>
      <ul className="oc-list pp-list">{order.map(([what, where, count, tone, fresh]) => <li key={what} className={fresh ? 'pt-fresh' : undefined}><span><b>{what}</b><small>{where ? <>from {tool(where)}</> : 'asked on Loopd'}</small></span><span className={`cs-pill ${tone}`}>{count}</span></li>)}</ul></section>, 'organizers');
  }
  if (beat <= 4) {
    const formed = beat === 4 || step > 0, added = beat === 4 && step >= 1;
    return page(sam, <>
      {formed ? <section className={`oc-card${beat === 3 ? ' pp-in' : ''}`} style={{ animationDelay: '0s' }}><span className="oc-tab">Formed near your club</span>
        <div className="pp-one"><PitchTicket ticket={sixAm(six)} act={added ? <span className="cs-pill yes">In the club</span> : <button className="cs-btn sm go pt-add">Add to Running Club</button>} /></div></section>
        : <section className="oc-card"><span className="oc-tab">Forming near your club</span><h2>6am run, Arts Quad</h2><p>5 of 6 are in. It’s on at 6.</p></section>}
      {added ? <section className="oc-card pp-in" style={{ animationDelay: '0s' }}><span className="oc-tab">Running Club</span><ul className="oc-list">
        <li><span><b>6am Crew</b><small>New · Tuesdays 6:00</small></span><span className="cs-pill yes">6 going</span></li>
        <li><span><b>Shared with the club</b><small className="pt-tools">{(['wa', 'dc', 'cal'] as Tool[]).map(tool)}</small></span><span className="cs-pill yes">Posted</span></li></ul></section> : null}</>, 'organizers');
  }
  if (beat === 5) return page(sam, <>
    <section className="oc-card"><span className="oc-tab">Next run</span><h2>6am Crew · Tue 6:00</h2><p>9 going. Loopd reminded them last night.</p></section>
    <section className="oc-card"><span className="oc-tab">Spring dues · $20</span><h2>{step ? 19 : 18} of 22 paid</h2>
      <div className="pt-bar"><i style={{ width: `${((step ? 19 : 18) / 22) * 100}%` }} /></div>
      <ul className="oc-list pp-list"><li><span><b>Not paid yet</b><small>Loopd reminds them on <span className="pt-tool wa">WhatsApp</span></small></span><span className="cs-pill hot">{step ? 3 : 4}</span></li>
        <li><span><b>Club roster</b><small>{step > 1 ? <>Synced to {tool('gs')} just now</> : 'Members, dues, attendance'}</small></span>{step > 1 ? <span className="cs-pill yes">Synced</span> : <button className="cs-btn sm pt-sheet">Sync to Sheets</button>}</li></ul></section></>, 'organizers');
  if (beat === 6) return page(sam, <>
    <section className="oc-card"><span className="oc-tab">Insights · this month</span><h2>Running Club</h2>
      <div className="pt-stats"><span><b>82%</b>show up</span><span><b>31</b>regulars</span><span><b>+14</b>new</span></div>
      <ul className="oc-list pp-list">
        <li><span><b>Best slot</b><small>Tuesdays 6am · 9 of 11 come back</small></span><span className="cs-pill yes">Keep</span></li>
        <li><span><b>Drifting</b><small>9 · most said 6am is too early</small></span><span className="cs-pill hot">9</span></li>
        <li><span><b>Wanted next</b><small>Sunday trail run · 9 asked</small></span><span className="cs-pill hot">New</span></li></ul></section>
    {step ? <section className="oc-card oc-ask pp-in" style={{ animationDelay: '0s' }}><span className="oc-tab">Loopd suggests</span><h2>Sunday trail run</h2><p>9 asked, 5 of them regulars. Sundays 9am suits the drifters.</p>
      <div className="oc-row">{step > 1 ? <span className="cs-pill yes pt-big">Posted · 3 of 5 in</span> : <button className="cs-btn go pt-setup">Set it up</button>}</div></section> : null}</>, 'organizers');
  // Beat 7: Sam hands the club on.
  return page(sam, step < 1 ? <section className="oc-card oc-ask"><span className="oc-tab">Hand over the club</span><h2>Next year’s president</h2>
    <ul className="oc-list pp-list"><li><span><b>Priya Shah</b><small>Regular · 8 of 9 runs · started the 6am Crew</small></span>{face('31', 'Priya')}</li></ul>
    <p>Everything carries over: 3 groups, 84 members, dues, every run’s record.</p><div className="oc-row"><button className="cs-btn go pt-hand">Hand over to Priya</button></div></section>
    : <><section className="oc-card oc-yes"><span className="oc-tab">Handed over</span><h2>Priya runs the club now</h2><p>Nothing to rebuild. You stay on as an alum.</p></section>
      <section className="oc-card pp-in" style={{ animationDelay: '.3s' }}><span className="oc-tab">Updated everywhere</span><ul className="oc-list pp-list">
        <li><span><b>Officer list</b><small>Priya, President</small></span>{tool('cg')}</li>
        <li><span><b>Group chat admin</b><small>Priya</small></span>{tool('wa')}</li>
        <li><span><b>Server owner</b><small>Priya</small></span>{tool('dc')}</li></ul></section></>, 'organizers');
}
