'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Rings } from '@/components/LoopGlyphs';
import { ToolIcon, type ToolPicture } from '@/components/tools/tool-icon';
import { animal } from '@/lib/campus/animals';
import '@/app/groups/tool-icons.css';
import './Landing.css';

/**
 * The landing page a signed-out visitor sees at `/`: public/demo/mockups-landing-esai.html, approved 2026-12-17.
 * ESAI's guest layout (a bar with four tabs, a hero with drifting tiles, a typing line, a dark band, a closing card,
 * footer columns) carrying the organizer pitch: Loopd is the AI platform that gives every organizer a team. The tabs'
 * pages are views of this one page, chosen by the address's hash (#clubs, #pricing/orgs, #faq/privacy). Sign-up and
 * log-in go to /sign-in, the door's sign-in card. The examples are marked as examples: no real group or person is shown.
 */

const SIGN_IN = '/sign-in';
/** Sign-up for someone who came to start a group: after it, the start page (openspec after-sign-in, D2). */
const START = '/sign-in?then=start';
type View = 'home' | 'clubs' | 'pricing' | 'faq';
const VIEWS: View[] = ['home', 'clubs', 'pricing', 'faq'];
/** The headline's role, in a school's colours each. */
const ROLES = [['cornell', 'club president.'], ['columbia', 'chapter president.'], ['nyu', 'coordinator.'], ['cuny', 'team captain.']] as const;
/** What a member's agent is asked, on the typing line. */
const ASKED = ['the AI club', 'my alumni chapter', 'the investment group', 'the consulting club'];
/** The closing card's group. */
const GROUPS = ['club', 'alumni chapter', 'investment group', 'association'];

// eslint-disable-next-line @next/next/no-img-element -- a 192px icon from public/animals
const Face = ({ n }: { n: number }) => <img src={animal(n - 1)} alt="" />;
const Chevron = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>;
const Tick = () => <svg viewBox="0 0 20 20" fill="none" strokeWidth={2}><path d="m5 10 3.5 3.5L15 7" /></svg>;
const Icon = ({ children }: { children: ReactNode }) => <i><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.7}>{children}</svg></i>;
const GRID = <><rect x="3" y="3" width="6" height="6" rx="1.5" /><rect x="11" y="3" width="6" height="6" rx="1.5" /><rect x="3" y="11" width="6" height="6" rx="1.5" /><rect x="11" y="11" width="6" height="6" rx="1.5" /></>;
const BUBBLE = <path d="M4 5h12v8H9l-4 3v-3H4z" />;
const LOCK = <><rect x="4" y="9" width="12" height="8" rx="2" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" /></>;

const MENUS: { label: string; items: { href: string; icon: ReactNode; title: string; line: string }[] }[] = [
  { label: 'Product', items: [
    { href: '#home/layers', icon: <><rect x="3" y="3" width="14" height="4" rx="1.5" /><rect x="3" y="8.5" width="14" height="4" rx="1.5" /><rect x="3" y="14" width="14" height="3" rx="1.5" /></>, title: 'The platform', line: 'Run your group on the tools it uses' },
    { href: '#clubs/tools', icon: GRID, title: 'Tools', line: 'Headcounts, votes, signatures' },
    { href: '#clubs/assistant', icon: BUBBLE, title: 'Your group’s assistant', line: 'Answers people and their agents' },
    { href: '#home/framework', icon: <><circle cx="7.5" cy="10" r="5" /><circle cx="12.5" cy="10" r="5" /></>, title: 'How it works', line: 'Where need meets a yes' },
  ] },
  { label: 'For organizers', items: [
    { href: '#clubs', icon: <><circle cx="7" cy="7" r="3" /><circle cx="14" cy="8" r="2.4" /><path d="M2 17c0-3 2.5-5 5-5s5 2 5 5M12 16c.3-2.2 1.6-3.6 3.5-3.6 1.6 0 2.5 1 2.5 2.6" /></>, title: 'Run your group', line: 'Clubs, chapters, associations' },
    { href: '#pricing/orgs', icon: <path d="M3 17V8l7-5 7 5v9zM8 17v-5h4v5" />, title: 'For organizations', line: 'Alumni chapters and associations' },
    { href: '#clubs/members', icon: LOCK, title: 'Members’ data', line: 'Members stay in control' },
  ] },
  { label: 'Resources', items: [
    { href: '#faq', icon: <><circle cx="10" cy="10" r="7.5" /><path d="M8 8a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.4M10 14h.01" /></>, title: 'FAQ', line: 'How Loopd works' },
    { href: '#faq/about', icon: <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 9v5M10 6.5h.01" />, title: 'About Loopd', line: 'Why we’re building it' },
    { href: '#faq/privacy', icon: LOCK, title: 'Privacy', line: 'Your data stays yours' },
  ] },
];

/** A tile in the hero's drifting columns: a member's animal, a tool's picture, or an ask in progress. */
type Tile = { face: number } | { tool: ToolPicture } | { kind: string; title: string; state: string };
const COLUMNS: { dir: 'up' | 'down'; delay?: string; tiles: Tile[] }[] = [
  { dir: 'up', tiles: [{ face: 7 }, { tool: 'count' }, { kind: 'Vote', title: 'Exec vote', state: '7 of 9 voted' }, { face: 14 }, { tool: 'when' }, { face: 22 }, { tool: 'chip' }] },
  { dir: 'down', tiles: [{ tool: 'vote' }, { face: 31 }, { kind: 'Sign', title: 'Agreement', state: '18 of 23 signed' }, { tool: 'dues' }, { face: 5 }, { tool: 'door' }, { face: 18 }] },
  { dir: 'up', delay: '-20s', tiles: [{ face: 7 }, { tool: 'count' }, { kind: 'Vote', title: 'Exec vote', state: '7 of 9 voted' }, { face: 14 }, { tool: 'when' }, { face: 22 }, { tool: 'chip' }] },
];
function TileView({ tile }: { tile: Tile }) {
  if ('face' in tile) return <div className="tile an"><Face n={tile.face} /></div>;
  if ('tool' in tile) return <ToolIcon tool={tile.tool} className="tile" />;
  return <div className="tile tkt"><span className="d">{tile.kind}</span><b>{tile.title}</b><small>{tile.state}</small></div>;
}

/** The plaited cord under the strip: three strands along a slow wave, each short piece in depth order with a page-coloured edge. */
function cordPaths() {
  const end = 1470, A = 9, waveL = 560, twist = 70, step = 2.5, cols = ['var(--action)', 'var(--ink)', 'var(--field-shadow)'];
  const base = (x: number) => 75 + 24 * Math.sin((x / waveL) * Math.PI * 2);
  const at = (x: number, s: number) => { const y = base(x), dy = (base(x + 1) - base(x - 1)) / 2, len = Math.hypot(1, dy), p = (x / twist) * Math.PI * 2 + (s * Math.PI * 2) / 3, o = A * Math.sin(p);
    return { x: x - (dy / len) * o, y: y + o / len, z: Math.cos(p) }; };
  const pieces: { z: number; s: number; d: string }[] = [];
  for (let x = -30; x < end; x += step) for (let s = 0; s < 3; s++) {
    const a = at(x, s), b = at(x + step, s);
    pieces.push({ z: (a.z + b.z) / 2, s, d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}` });
  }
  pieces.sort((a, b) => a.z - b.z);
  return pieces.map(q => `<path d="${q.d}" stroke="var(--page)" stroke-width="12" stroke-linecap="butt"/><path d="${q.d}" stroke="${cols[q.s]}" stroke-width="7" stroke-linecap="round"/>`).join('');
}
function Cord() {
  const svg = useRef<SVGSVGElement>(null);
  // Some 3,600 short paths: drawn in the browser, so the page's HTML stays small.
  useEffect(() => { if (svg.current) svg.current.innerHTML = cordPaths(); }, []);
  return <div className="cordwrap"><svg ref={svg} className="cord" viewBox="0 0 1440 150" aria-hidden="true" /></div>;
}

/**
 * The framework, drawn: what the group needs and what a member will say yes to, two circles that slide together when the
 * card comes into view. Where they meet, the commitment appears as an ask card. An example, and labelled so.
 */
function Meet() {
  const box = useRef<HTMLDivElement>(null), [met, setMet] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el) return;
    // With no way to tell when it is seen, the circles simply meet.
    if (typeof IntersectionObserver === 'undefined') { const now = setTimeout(() => setMet(true)); return () => clearTimeout(now); }
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setMet(true); seen.disconnect(); } }, { threshold: 0.45 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={box} className={`vn${met ? ' met' : ''}`}>
      <div className="c a"><b>The group needs</b><span>8 people</span><span>Thursday</span><span>A room</span></div>
      <div className="c b"><b>A member says yes to</b><span>Thursdays</span><span>AI talks</span><span>After 6</span></div>
      <div className="meet"><div className="ask"><small>Example</small><strong>Workshop night</strong><em>Thu 7:00 PM · 6 of 8 in</em></div><b>The commitment</b></div>
    </div>
  );
}

const Brand = () => <a className="brand" href="#home"><i><Rings inline /></i>Loopd</a>;

/** The typing line's words. They hold their own letters and timer, so only this line is drawn again as it types. */
function Typed() {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    let line = 0, at = 0, back = false, next: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = ASKED[line]; setTyped(word.slice(0, at));
      if (!back && at < word.length) at++; else if (!back) { back = true; next = setTimeout(tick, 1600); return; } else if (at > 0) at--; else { back = false; line = (line + 1) % ASKED.length; }
      next = setTimeout(tick, back ? 35 : 75);
    };
    tick();
    return () => clearTimeout(next);
  }, []);
  return <b>{typed}</b>;
}
/** The closing card's group, turning by itself for the same reason. */
function Group() {
  const [group, setGroup] = useState(0);
  useEffect(() => { const turn = setInterval(() => setGroup(g => (g + 1) % GROUPS.length), 2400); return () => clearInterval(turn); }, []);
  return <span>{GROUPS[group]}</span>;
}

export function Landing() {
  const [view, setView] = useState<View>('home');
  const [open, setOpen] = useState<string | null>(null);
  const [role, setRole] = useState(0), [leaving, setLeaving] = useState(false);

  // Views: #view or #view/anchor, as the tabs link.
  useEffect(() => {
    const route = (first: boolean) => {
      const [name, anchor] = location.hash.slice(1).split('/');
      setView(VIEWS.includes(name as View) ? name as View : 'home'); setOpen(null);
      // A new view opens at its top, or at the part the link names; the first load keeps where the browser put it.
      requestAnimationFrame(() => { const el = anchor && document.getElementById(anchor); if (el) el.scrollIntoView({ behavior: 'smooth' }); else if (!first) scrollTo(0, 0); });
    };
    const changed = () => route(false);
    route(true); addEventListener('hashchange', changed);
    return () => removeEventListener('hashchange', changed);
  }, []);

  // The rolling role: the page wears each school's colours in turn while the role changes.
  useEffect(() => {
    let swap: ReturnType<typeof setTimeout>;
    const roll = setInterval(() => { setLeaving(true); swap = setTimeout(() => { setRole(r => (r + 1) % ROLES.length); setLeaving(false); }, 330); }, 3600);
    return () => { clearInterval(roll); clearTimeout(swap); };
  }, []);

  const on = (name: View) => (view === name ? 'on' : undefined);
  return (
    <div className="ld" data-kit={ROLES[role][0]}>
      <header className="ld-bar"><div className="wrap">
        <Brand />
        <nav className="tabs" aria-label="Main">
          {MENUS.slice(0, 2).map(menu => <Menu key={menu.label} menu={menu} open={open === menu.label} setOpen={setOpen} />)}
          <div className="tab"><a href="#pricing" aria-current={view === 'pricing' ? 'page' : undefined}>Pricing</a></div>
          <Menu menu={MENUS[2]} open={open === MENUS[2].label} setOpen={setOpen} />
        </nav>
        <div className="end"><Link className="pill sm" href={START}>Sign up</Link><Link className="pill sm go" href={SIGN_IN}>Log in</Link></div>
      </div></header>

      <main data-view="home" className={on('home')}>
        <section className="hero glow"><div className="wrap">
          <div>
            <span className="chip">For organizers</span>
            <h1>A team for every <span className={`school ${leaving ? 'out' : 'in'}`}>{ROLES[role][1]}</span></h1>
            <p className="lede">Behind every great event is someone holding it together, chasing every reply in a group chat. Loopd is the AI platform that gives them a team.</p>
            <ul className="points">
              <li><i><svg viewBox="0 0 20 20" fill="none" strokeWidth={1.8}>{GRID}</svg></i>Pick a tool for the job.</li>
              <li><i><svg viewBox="0 0 20 20" fill="none" strokeWidth={1.8}><path d="M3 10h4l2 4 3-8 2 4h3" /></svg></i>Track every ask until it’s done.</li>
              <li><i><svg viewBox="0 0 20 20" fill="none" strokeWidth={1.8}>{BUBBLE}</svg></i>Let your assistant do the chasing.</li>
            </ul>
            <div className="ctas"><Link className="pill go" href={START}>Start your group</Link><a className="pill" href="#clubs">See the tools</a></div>
          </div>
          <div className="stage">
            <div className="drift" aria-hidden="true">
              {COLUMNS.map((column, c) => <div key={c} className={`col ${column.dir}`}><div className="run" style={column.delay ? { animationDelay: column.delay } : undefined}>
                {/* Each column twice, so the run loops without a seam. */}
                {[...column.tiles, ...column.tiles].map((tile, t) => <TileView key={t} tile={tile} />)}
              </div></div>)}
            </div>
          </div>
        </div></section>

        <div className="strip"><div className="wrap"><span className="chip plain">Built for</span>
          <b style={{ color: 'oklch(48.5% 0.185 27)' }}>Clubs</b><b style={{ color: 'oklch(46% 0.14 255)' }}>Alumni chapters</b><b style={{ color: 'oklch(40% 0.2 305)' }}>Associations</b><b style={{ color: 'oklch(38% 0.18 264)' }}>Investment groups</b></div></div>

        <Cord />

        <section className="block" id="agents"><div className="wrap"><div className="ld-head">
          <span className="chip">Why now</span>
          <h2>Your members are asking their agents</h2>
          <p>A website made a group visible to people. Now people hand errands to AI agents, and an agent finds only your group’s name. Loopd gives your group something agents can read and act on.</p>
          <p className="type">what’s on this weekend at <Typed /><i /></p>
          <div className="ctas"><Link className="pill go" href={START}>Give your group an assistant</Link><a className="pill" href="#clubs/assistant">How the assistant works</a></div>
        </div></div></section>

        <section className="block" id="layers" style={{ paddingTop: 0 }}><div className="wrap"><div className="ld-head">
          <span className="chip plain">The product</span>
          <h2>Three layers. One team.</h2>
          <p>Loopd is the AI platform that gives every organizer a team.</p></div>
          <div className="tracks">
            <div className="trk"><span className="chip">1 · The platform</span><h3>Run your group</h3><p>Your group’s home, on top of the tools it already uses.</p></div>
            <div className="trk"><span className="chip">2 · The tools</span><h3>Pick and pin the jobs</h3><p>Get a headcount, find a time, collect signatures. Each one creates an ask that’s tracked until it’s done.</p></div>
            <div className="trk"><span className="chip">3 · The assistant</span><h3>Answers and chases</h3><p>Answers anyone who asks, a person or their agent, and follows up on every open ask.</p></div>
            <div className="trk"><span className="chip plain">And for members</span><h3>Their data, their call</h3><p>Members can see, edit, export and delete what Loopd holds about them.</p></div>
          </div></div></section>

        <section className="block tint" id="examples"><div className="wrap">
          <div className="lefthead"><h2>A week of asks, handled</h2><p>What an organizer’s week looks like on Loopd. These three are examples, not real groups.</p></div>
          <div className="cards3">
            <article className="mini"><div className="t"><span className="chip">Investment group</span><h3>Exec vote on the spring pick</h3><p>Get a vote · closes Fri 5:00 PM</p></div>
              <div className="s"><b>7 of 9 voted</b><div className="faces">{[5, 11, 18, 26].map(n => <Face key={n} n={n} />)}</div><span className="unl" style={{ color: 'var(--ink-2)' }}>Assistant reminded the last 2 on Wednesday</span></div></article>
            <article className="mini"><div className="t"><span className="chip">Alumni chapter</span><h3>Membership agreement</h3><p>Collect signatures</p></div>
              <div className="s"><b>23 of 23 signed</b><div className="faces">{[2, 9, 16, 24, 33].map(n => <Face key={n} n={n} />)}</div><span className="unl"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2}><path d="m5 10 3.5 3.5L15 7" /></svg>Done</span></div></article>
            <article className="mini"><div className="t"><span className="chip">AI club</span><h3>Workshop night</h3><p>Get a headcount · Thu 7:00 PM</p></div>
              <div className="s"><b>6 of 8 in</b><div className="faces">{[12, 20, 29].map(n => <Face key={n} n={n} />)}</div><span className="unl" style={{ color: 'var(--ink-2)' }}>2 short of 8</span></div></article>
          </div>
          <p className="note">Every tool creates an ask, and the ask stays open until it’s done.</p>
        </div></section>

        <section className="block" id="framework"><div className="wrap">
          <div className="lefthead"><h2>Your hub and your assistant</h2><p>One place for everything open, and someone who answers and follows up.</p></div>
          <div className="feat">
            <article className="fc"><div className="pic"><div className="lines"><span className="hot">Workshop night · 2 short of 8</span><span>Exec vote · waiting on 2</span><span>Agreement · 18 of 23 signed</span><span>Speaker dinner · ready</span></div></div>
              <div className="tx"><span className="chip">Your hub</span><h3>Every ask, tracked until it’s done</h3><p>Home lists what’s open and the one thing holding each ask up.</p></div></article>
            <article className="fc"><div className="pic"><div className="lines"><span>A member’s agent: what’s on this weekend?</span><span className="hot">Workshop night, Thu 7 PM. 6 going.</span><span>Reminded the 5 who haven’t replied</span></div></div>
              <div className="tx"><span className="chip">Your assistant</span><h3>Answers anyone, chases everyone</h3><p>People and their agents ask. The assistant answers from your group’s record and follows up for you.</p></div></article>
            <article className="fc venn"><div className="pic"><Meet /></div>
              <div className="tx"><span className="chip">How it works</span><h3>Where the need meets a yes</h3><p>Every ask lives in the overlap: what the group needs, what each member will say yes to, and the commitment where both are true. Over time, the overlap shows you what your members actually say yes to.</p><a className="pill sm" href="#clubs/tools" style={{ justifySelf: 'start' }}>See the tools</a></div></article>
          </div></div></section>

        <section className="band"><div className="wrap">
          <div className="top"><h2>Free for organizers.<br />Free for members.</h2><p>We’re starting with clubs at Cornell this spring. Membership organizations with budgets, like alumni chapters and professional associations, come next.</p></div>
          <div className="stats"><div><b>3</b><span>layers: platform, tools, assistant</span></div><div><b>$0</b><span>for members, always</span></div><div><b>5</b><span>Cornell clubs start free this spring</span></div></div>
        </div></section>

        <section className="ask"><div className="wrap"><h3>Ask your AI what Loopd does for your group</h3>
          <nav>
            <a className="pill" href="https://chatgpt.com/?q=What%20is%20Loopd%20(getloopdin.social)%3F" target="_blank" rel="noreferrer">ChatGPT</a>
            <a className="pill" href="https://claude.ai/new?q=What%20is%20Loopd%20(getloopdin.social)%3F" target="_blank" rel="noreferrer">Claude</a>
            <a className="pill" href="https://gemini.google.com/" target="_blank" rel="noreferrer">Gemini</a>
            <a className="pill" href="https://www.perplexity.ai/search?q=What%20is%20Loopd%20(getloopdin.social)%3F" target="_blank" rel="noreferrer">Perplexity</a>
          </nav></div></section>

        <section className="close"><div className="wrap"><div className="closer">
          <h2>A team for your <Group /></h2>
          <p>Keep people, and their agents, in the loop.</p>
          <Link className="pill go" href={START}>Start your group</Link></div></div></section>
      </main>

      <main data-view="clubs" className={on('clubs')}>
        <section className="ph glow"><div className="wrap"><span className="chip">For organizers</span><h1>Run your group without the chasing</h1>
          <p>Your group gets a home on Loopd, on top of the tools it already uses. Pick the jobs that eat your week and pin them.</p>
          <div className="ctas"><Link className="pill go" href={START}>Start your group</Link><a className="pill" href="#pricing/orgs">For organizations</a></div></div></section>
        <section className="block" id="tools" style={{ paddingTop: 40 }}><div className="wrap">
          <div className="ld-head"><h2>Ready-made jobs</h2><p>One tool for each job. Pin the one you use most and Loopd puts it first.</p></div>
          <div className="tracks">
            <div className="trk"><span className="chip">Headcount</span><h3>Get a headcount</h3><p>Ask who’s in by a date, with the least you need. See how many short you are.</p></div>
            <div className="trk"><span className="chip">Time</span><h3>Find a time</h3><p>Members mark when they’re free. You pick the time and send it.</p></div>
            <div className="trk"><span className="chip">Signatures</span><h3>Collect signatures</h3><p>Send the agreement once. See who has signed while the rest get reminded.</p></div>
            <div className="trk"><span className="chip">Vote</span><h3>Get a vote</h3><p>Set a deadline. Votes come in, and anyone who hasn’t voted gets a reminder.</p></div>
          </div></div></section>
        <section className="block tint"><div className="wrap split">
          <div><span className="chip">Your group’s home</span><h2 style={{ marginTop: 14 }}>What’s open, and the one thing holding it up</h2><p>Home lists every open ask, soonest first, with its progress and what’s missing: “2 short of 8”, “Waiting on 3 people”, “Ready”. Counts only, never a name.</p></div>
          <div className="hubpic"><div className="ld-row"><div><b>Workshop night</b><small>2 short of 8</small></div><span className="meter"><i style={{ width: '75%' }} /></span></div>
            <div className="ld-row"><div><b>Membership agreement</b><small>Ready</small></div><span className="meter"><i style={{ width: '100%' }} /></span></div>
            <div className="key"><div><b>Get a headcount</b><small>Your pinned tool</small></div><span className="pill sm" style={{ background: 'var(--field)', color: 'var(--ink)' }}>Start</span></div></div>
        </div></section>
        <section className="block" id="assistant"><div className="wrap split">
          <div className="hubpic"><div className="ld-row"><div><b>What’s on this weekend?</b><small>Asked by a member’s agent</small></div><span className="chip plain">Agent</span></div>
            <div className="ld-row"><div><b>Workshop night, Thu 7 PM. 6 going.</b><small>Your group’s assistant</small></div><span className="chip plain">Answer</span></div>
            <div className="key"><div><b>Reminding 5 people</b><small>Workshop night headcount</small></div><span className="pill sm" style={{ background: 'var(--field)', color: 'var(--ink)' }}>See</span></div></div>
          <div><span className="chip">Your group’s assistant</span><h2 style={{ marginTop: 14 }}>Answers anyone who asks, and does the chasing</h2><p>People and their AI agents can ask about your group. The assistant answers from your group’s record, only what you’ve made public, and follows up on every open ask.</p><div className="ctas" style={{ marginTop: 22 }}><Link className="pill" href={SIGN_IN}>Give your group an assistant</Link></div></div>
        </div></section>
        <section className="block tint" id="members"><div className="wrap"><div className="ld-head"><span className="chip">Your members’ data</span><h2>Members keep control of their own information</h2>
          <p>Each member can see what Loopd holds about them, edit it, export it and delete it. Organizers see what members choose to share.</p>
          <div className="ctas"><Link className="pill go" href={START}>Start your group</Link><a className="pill" href="#faq/privacy">How privacy works</a></div></div></div></section>
      </main>

      <main data-view="pricing" className={on('pricing')}>
        <section className="ph glow"><div className="wrap"><span className="chip">Pricing</span><h1>Free while we start</h1><p>Members never pay. Organizers in this spring’s pilots run free.</p></div></section>
        <section style={{ padding: '30px 0 80px' }}><div className="wrap">
          <div className="plans">
            <div className="plan"><h3>Members</h3><div className="price"><b>$0</b><span>always</span></div>
              <ul><li><Tick />Join any group</li><li><Tick />Ask your group’s assistant</li><li><Tick />See, edit, export and delete your data</li></ul>
              <Link className="pill" href={SIGN_IN}>Join a group</Link></div>
            <div className="plan mid"><h3>Organizers</h3><div className="price"><b>$0</b><span>this spring</span></div>
              <ul><li><Tick />Every tool</li><li><Tick />Your group’s assistant</li><li><Tick />Home with every open ask</li></ul>
              <Link className="pill go" href={START}>Start your group</Link></div>
            <div className="plan"><h3>Organizations</h3><div className="price"><b>Let’s talk</b><span>for groups with a budget</span></div>
              <ul><li><Tick />Alumni chapters</li><li><Tick />Professional associations</li><li><Tick />Every chapter or committee on one platform</li></ul>
              <a className="pill" href="#pricing/orgs">Talk to us</a></div>
          </div>
          <div className="inst" id="orgs"><div><h2>For alumni chapters and associations</h2><p>Membership organizations get the platform for every chapter or committee. We’ll set pricing with our first partners.</p></div>
            <div className="two"><div><b>Now</b><span>Cornell clubs, this spring</span></div><div><b>Next</b><span>Alumni chapters and associations</span></div><Link className="pill" href={SIGN_IN} style={{ background: 'var(--field)', color: 'var(--ink)' }}>Talk to us</Link></div></div>
        </div></section>
      </main>

      <main data-view="faq" className={on('faq')}>
        <section className="ph glow"><div className="wrap"><span className="chip">Resources</span><h1>Questions</h1><p>How Loopd works, who it’s for, and what happens to your data.</p></div></section>
        <section className="faq"><div className="wrap">
          <h2 className="chip" id="about">About Loopd</h2>
          <details open><summary>What is Loopd?</summary><p>The AI platform that gives every organizer a team: a home for your group, tools for the jobs that eat your week, and an assistant that answers questions and chases replies.</p></details>
          <details><summary>Who is it for?</summary><p>Organizers of clubs, alumni chapters, professional associations and other membership groups, and their members.</p></details>
          <details><summary>Where is it starting?</summary><p>With clubs at Cornell, this spring.</p></details>
          <h2 className="chip">Using Loopd</h2>
          <details><summary>What’s an ask?</summary><p>When you start a tool, like a headcount or a vote, Loopd creates an ask and tracks it until it’s done. Home shows what’s still holding it up.</p></details>
          <details><summary>What does the assistant do?</summary><p>It answers questions about your group, from people and from their AI agents, and reminds members about open asks.</p></details>
          <details><summary>Does it replace our group chat?</summary><p>No. Loopd runs on top of the tools your group already uses.</p></details>
          <h2 className="chip" id="privacy">Privacy</h2>
          <details><summary>What does an organizer see about me?</summary><p>What you choose to share.</p></details>
          <details><summary>Can I delete my data?</summary><p>Yes. You can see, edit, export and delete what Loopd holds about you.</p></details>
          <h2 className="chip">Pricing</h2>
          <details><summary>What does it cost?</summary><p>Members never pay. Organizers in this spring’s pilots run free.</p></details>
        </div></section>
      </main>

      <footer><div className="wrap">
        <div className="cols">
          <div><Brand /></div>
          <div><h4>Product</h4><ul><li><a href="#home/layers">The platform</a></li><li><a href="#clubs/tools">Tools</a></li><li><a href="#clubs/assistant">Assistant</a></li><li><a href="#pricing">Pricing</a></li></ul></div>
          <div><h4>For organizers</h4><ul><li><a href="#clubs">Run your group</a></li><li><a href="#pricing/orgs">For organizations</a></li><li><a href="#clubs/members">Members’ data</a></li></ul></div>
          <div><h4>Support</h4><ul><li><a href="#faq">FAQ</a></li><li><a href="#faq/about">About</a></li><li><Link href="/privacy">Privacy</Link></li></ul></div>
        </div>
        <div className="base"><span>© {new Date().getFullYear()} Loopd</span><nav><Link className="pill sm" href="/privacy">Privacy</Link><Link className="pill sm" href="/terms">Terms</Link></nav></div>
      </div></footer>
    </div>
  );
}

/** A tab with a menu: opens on hover and on press, like ESAI's. */
function Menu({ menu, open, setOpen }: { menu: typeof MENUS[number]; open: boolean; setOpen: (label: string | null) => void }) {
  return (
    <div className={`tab${open ? ' open' : ''}`} onMouseEnter={() => setOpen(menu.label)} onMouseLeave={() => setOpen(null)}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(open ? null : menu.label)}>{menu.label} <Chevron /></button>
      <div className="menu">
        {menu.items.map(item => <a key={item.href} href={item.href}><Icon>{item.icon}</Icon><b>{item.title}</b><small>{item.line}</small></a>)}
      </div>
    </div>
  );
}
