'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { answerOnYouAction, askGroupAction, claimOnYouAction, interestOnYouAction, suggestSessionAction, type OnYouResult } from '@/app/c/actions';
import { readDue } from '@/lib/campus/line';
import type { OnYouClaim, OnYouGroup, OnYouItem, OnYouView } from '@/lib/campus/on-you';
import { usePressWait } from '@/components/loading/press-wait';
import { Seal, type BarClub } from './club';
import type { BarGroup } from '@/lib/campus/bar-groups';
import { groupPath } from '@/lib/emba/group-path';
import { SeatsSmall } from '@/components/loading/seats';
import { PANEL_GROUP } from '@/lib/home/landing';
import '@/app/c/on-you.css';

// The person's groups and On you, at the top of the side panel (openspec loop-on-you, side-panel, then group-switcher). One
// group is shown at a time, with its sections; its card opens a picker of every group, each with how many things in it
// wait on the person. On you is a counter, and behind it what the person's groups need from them, soonest first. A row is acted on
// where it is. When it is done it says so, fades, and the rows under it slide up: nothing jumps, and the list keeps its place.

const LABEL = { vote: 'Vote', do: 'Do', show: 'Show up', missed: 'Missed' } as const;
/** How a finished row leaves: it says what was recorded, fades, then the space it held closes. */
export const LEAVE = { fade: 800, fold: 1120, gone: 1520 } as const;
/** Something on the campus week the person is going to. */
export type Going = { id: string; title: string; when: string; href: string; place: string | null; people: number; faces: string[] };
type Leaving = { id: string; at: number; text: string; phase: 'said' | 'out' | 'fold'; row?: OnYouItem; claim?: OnYouClaim };

const Tick = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
/** Puts back, at the place it held, anything that is leaving and that the server no longer lists. */
function withLeaving<T extends { id: string }>(listed: T[], leaving: Leaving[], pick: (each: Leaving) => T | undefined): T[] {
  const all = [...listed];
  for (const each of [...leaving].sort((a, b) => a.at - b.at)) { const kept = pick(each); if (kept && !all.some(one => one.id === kept.id)) all.splice(Math.min(each.at, all.length), 0, kept); }
  return all;
}

/** A group's address without the page it opens on. */
const base = (href: string) => href.replace(/\/(team|games)$/, '');

/** One of the person's groups as the side panel draws it. `joined` false: an official club they are on the list of. */
type DockGroup = { id: string; href: string; name: string; inside: boolean; picture: string | null; on: number; official: boolean; runs: boolean; joined: boolean };
/** The group whose page is open: the deepest that holds the address. */
const currentOf = <T extends { href: string }>(groups: T[], path: string) => groups.filter(group => path === base(group.href) || path.startsWith(`${base(group.href)}/`)).sort((a, b) => b.href.length - a.href.length)[0];
// Between pages in the same tab, the group last shown: read before the cookie, which only the server sees on a first load.
let lastShown: string | null = null;
/** The group the switcher shows: the one whose page is open, else the one shown last, else the first joined. */
const shownOf = (groups: DockGroup[], path: string, last: string | null) => currentOf(groups, path) ?? [lastShown, last].map(at => groups.find(group => base(group.href) === at)).find(Boolean) ?? groups.find(group => group.joined) ?? groups[0];

const ICON: Record<string, string> = {
  Home: 'M3.5 9 10 3.5 16.5 9v7.5h-4.5v-4.5h-4v4.5H3.5z', Team: 'M5 4.5h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM3 8.5h14M7 3v3M13 3v3',
  Members: 'M4.7 7.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M11.3 8.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M2.5 16c.6-2.8 2.6-4.3 5-4.3s4.4 1.5 5 4.3M12.5 12.3c2.2-.3 4 1 4.6 3.7',
  Tools: 'M5 3h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM13 3h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 11h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2zM11 14a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  Money: 'M5 5h10a2.5 2.5 0 0 1 2.5 2.5v5.5a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 13V7.5A2.5 2.5 0 0 1 5 5zM7.7 10.2a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0',
  Games: 'M3 3h6.5v6.5H3zM10.5 3H17v6.5h-6.5zM3 10.5h6.5V17H3zM10.5 10.5H17V17h-6.5z',
};
ICON.Dues = ICON.Money;
const Icon = ({ of }: { of: string }) => <svg className="cs-dock-ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[of]} /></svg>;
const Mark = ({ group }: { group: DockGroup }) => <i className="cs-dock-mk" aria-hidden="true">{group.picture
  // eslint-disable-next-line @next/next/no-img-element -- the group's drawn picture, served from /animals and cached
  ? <img src={group.picture} alt="" />
  : group.name.trim().slice(0, 1).toUpperCase()}</i>;
const what = (group: DockGroup) => !group.joined ? 'Official club, on its list' : group.official ? 'Official club' : group.runs ? 'You run it' : 'Member';

/**
 * One group at a time in the side panel (openspec group-switcher, public/demo/mockups-group-picker.html A): a card for the
 * group shown, its sections under it as full rows, and the card opens a picker beside the panel with every group the
 * person is in, the one inside another after it, then official clubs they have not joined. The sections are the ones a
 * group's head has (app/groups/suite-nav.tsx), Home first for someone who runs it; Money and Games come last, known only
 * once On you is read, so arriving they add a row at the end and move nothing.
 */
function Switcher({ groups, path, last, money, open, setOpen, member }: { groups: DockGroup[]; path: string; last: string | null; money: boolean; open: boolean; setOpen: (open: boolean) => void; member: boolean }) {
  const [find, setFind] = useState('');
  const current = currentOf(groups, path), shown = shownOf(groups, path, last);
  useEffect(() => {
    if (!current?.joined) return;
    lastShown = base(current.href);
    document.cookie = `${PANEL_GROUP}=${lastShown}; path=/; max-age=31536000; samesite=lax`;
  }, [current]);
  if (!shown) return null;
  const at = base(shown.href);
  const sections = ([shown.runs && ['Home', `${at}/home`], ['Team', `${at}/team`], ['Members', at, `${at}/add`], shown.runs && ['Tools', `${at}/tools`], money && [shown.runs ? 'Money' : 'Dues', `${at}/money`], shown.official && ['Games', `${at}/games`]]
    .filter(Boolean) as string[][]);
  const words = find.trim().toLowerCase(), listed = groups.filter(group => !words || group.name.toLowerCase().includes(words));
  const row = (group: DockGroup) => <Link key={group.id} className={`cs-dock-pk${group.inside ? ' in' : ''}`} href={group.href} aria-current={group.id === shown.id ? 'true' : undefined}>
    <Mark group={group} /><span><b>{group.name}{group.official && <Seal />}</b><small>{what(group)}</small></span>
    {group.on > 0 && <b className="cs-oy-n">{group.on}<span className="cs-gr-sr"> on you</span></b>}</Link>;
  return <>
    <button className="cs-dock-switch" aria-expanded={open} aria-controls="cs-dock-pick" aria-label={`${shown.name}, switch group`} onClick={() => { setOpen(!open); setFind(''); }}>
      <Mark group={shown} /><span><b>{shown.name}{shown.official && <Seal />}</b><small>{shown.on > 0 ? `${shown.on} on you` : what(shown)}</small></span>
      <svg className="cs-dock-ud" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 4.5 6 2l2.5 2.5M3.5 7.5 6 10l2.5-2.5" /></svg></button>
    {open && <div className="cs-dock-pick" id="cs-dock-pick" role="region" aria-label="Your groups">
      {groups.length > 6 && <input className="cs-dock-find" aria-label="Find a group" placeholder="Find a group" value={find} onChange={event => setFind(event.target.value)} autoFocus />}
      {listed.filter(group => group.joined).map(row)}
      {listed.some(group => !group.joined) && <><span className="cs-dock-label">Official clubs</span>{listed.filter(group => !group.joined).map(row)}</>}
      <div className="cs-dock-pick-foot">{member && <Link className="cs-btn sm" href="/groups/new">Start a group</Link>}<Link className="cs-btn sm" href="/groups">All groups</Link></div>
    </div>}
    <nav className="cs-dock-sub" aria-label={`${shown.name} sections`}>
      {sections.map(([label, href, also]) => <Link key={label} className="cs-dock-item" href={href} aria-current={path === href || path === also ? 'page' : undefined}><Icon of={label} /><span>{label}</span></Link>)}</nav>
  </>;
}

/**
 * The side panel's top while On you is still being read: the switcher with the groups the bar already has, so the panel
 * does not empty and fill again on every page. Counts, pictures and Money arrive with On you.
 */
export function OnYouWait({ groups }: { groups: BarGroup[] }) {
  const path = usePathname() ?? '', [open, setOpen] = useState(false);
  const list: DockGroup[] = groups.map(group => ({ id: group.id, href: `${groupPath(group.namespace, group.slug)}/team`, name: group.name, inside: group.depth > 0, picture: null, on: 0, official: false, runs: group.runs, joined: true }));
  if (!list.length) return <SeatsSmall size={16} first />;
  return <div className="cs-oy-pair cs-dock-oy">
    <Switcher groups={list} path={path} last={null} money={false} open={open} setOpen={setOpen} member />
    <div className="cs-oy"><span className="cs-dock-item cs-oy-pill"><span>On you</span><SeatsSmall size={16} first /></span></div>
  </div>;
}

export function OnYouPanel({ view, going = [], club = null, money = false, last = null }: { view: OnYouView; going?: Going[]; /** Dues are set up on this server, so a group has Money (Dues for a member). */ money?: boolean; /** The person's official clubs, the one opened last first: one they are on the list of and have not joined has a row too, to its Games. */ club?: BarClub | null; /** The address of the group the switcher showed last (the PANEL_GROUP cookie). */ last?: string | null }) {
  const [open, setOpen] = useState<'oy' | 'pick' | null>(view.claims.length > 0 ? 'oy' : null), [asking, setAsking] = useState(false), [busy, start] = useTransition();
  usePressWait(busy);
  const [leaving, setLeaving] = useState<Leaving[]>([]), [notes, setNotes] = useState<Record<string, string>>({});
  // What has left stays gone, also while the list the server sent is a moment behind.
  const [finished, setFinished] = useState<string[]>([]), listed = <T extends { id: string }>(all: T[]) => all.filter(each => !finished.includes(each.id) || leaving.some(one => one.id === each.id));
  const box = useRef<HTMLDivElement>(null), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const path = usePathname() ?? '', clubs = club ? [club, ...club.more] : [];
  // An official club the person is on the list of and has not joined comes first, to its Games; then their groups, a group inside another after it.
  const groups = [
    ...clubs.filter(each => !view.mine.some(group => base(group.href) === base(each.href))).map(each => ({ id: each.href, href: each.href, name: each.name, inside: false, picture: each.picture, on: 0, official: true, joined: false, runs: false })),
    ...view.mine.map(group => ({ id: group.id, href: group.href, name: group.name, inside: !!group.inside, picture: group.picture, on: group.on, official: clubs.some(each => base(each.href) === base(group.href)), joined: true, runs: group.runs }))];
  // A panel shuts the moment a link in it is pressed: the page is on its way, and an open panel over it reads as stuck.
  const shut = (event: { target: EventTarget }) => { if ((event.target as Element).closest('a[href]')) setOpen(null); };
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent | KeyboardEvent) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.current?.contains(event.target as Node)) setOpen(null); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', away);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', away); };
  }, [open]);

  const rows = withLeaving(listed(view.items), leaving, each => each.row), claims = withLeaving(listed(view.claims), leaving, each => each.claim);
  const state = (id: string) => leaving.find(each => each.id === id);
  const leave = (gone: Omit<Leaving, 'phase'>) => {
    setLeaving(all => [...all.filter(each => each.id !== gone.id), { ...gone, phase: 'said' }]); setFinished(all => [...all, gone.id]);
    const step = (phase: Leaving['phase'] | null, after: number) => timers.current.push(setTimeout(() => setLeaving(all => phase ? all.map(each => each.id === gone.id ? { ...each, phase } : each) : all.filter(each => each.id !== gone.id)), after));
    step('out', LEAVE.fade); step('fold', LEAVE.fold); step(null, LEAVE.gone);
  };
  /** Runs a row's write. Saved, or no longer there to act on: the row says so and leaves. Refused: it says why and stays. */
  const run = (gone: Omit<Leaving, 'phase' | 'text'>, said: string, action: () => Promise<OnYouResult>) => start(async () => {
    setNotes(all => ({ ...all, [gone.id]: '' }));
    const result = await action();
    if (result.ok) leave({ ...gone, text: said });
    else if (result.signIn) location.assign(`/sign-in?redirect_url=${encodeURIComponent(location.pathname)}`);
    else if (result.gone) leave({ ...gone, text: result.message });
    else setNotes(all => ({ ...all, [gone.id]: result.message }));
  });

  const shell = (id: string, kind: string, inner: React.ReactNode) => { const going = state(id); return <li key={id} className={`cs-oy-row ${kind} ${going ? `done ${going.phase}` : ''}`}><div className="cs-oy-clip"><div className="cs-oy-card">{inner}</div></div></li>; };
  const said = (id: string) => { const going = state(id); return going ? <span className="cs-oy-said" role="status"><Tick />{going.text}</span> : null; };
  const note = (id: string) => notes[id] ? <span className="cs-oy-note" role="alert">{notes[id]}</span> : null;

  const ask = (item: OnYouItem, at: number) => {
    const gone = { id: item.id, at, row: item }, act = item.act;
    return shell(item.id, `k-${item.k} ${item.soon ? 'soon' : ''}`, <>
      <span className="cs-oy-k">{LABEL[item.k]}</span><time className="cs-oy-when">{item.when}</time>
      <span className="cs-oy-what">{item.what}</span><span className="cs-oy-grp">{item.group}{item.note ? ` · ${item.note}` : ''}</span>
      {(act || notes[item.id]) && <div className="cs-oy-act">{said(item.id) ?? <>
        {act?.type === 'done' && <button className="cs-btn sm go" disabled={busy} onClick={() => run(gone, 'Done', () => answerOnYouAction(item.scope, act.number))}>Done</button>}
        {act?.type === 'pick' && act.options.map(option => <button key={option.number} className="cs-btn sm" disabled={busy} onClick={() => run(gone, `You voted ${option.label}`, () => answerOnYouAction(item.scope, act.number, option.number))}>{option.label}</button>)}
        {act?.type === 'go' && <><button className="cs-btn sm go" disabled={busy} onClick={() => run(gone, 'You are in', () => interestOnYouAction(item.scope, act.event, true))}>I&apos;m in</button>
          <button className="cs-btn sm" disabled={busy} onClick={() => run(gone, 'Not for you', () => interestOnYouAction(item.scope, act.event, false))}>Not for me</button></>}
        {act?.type === 'open' && <Link className="cs-btn sm" href={act.href}>{act.label}</Link>}
        {note(item.id)}</>}</div>}
    </>);
  };
  const hand = (claim: OnYouClaim, at: number) => {
    const gone = { id: claim.id, at, claim };
    return shell(claim.id, 'cs-oy-hand', <>
      <span className="cs-oy-k">Yours?</span>{claim.due && <time className="cs-oy-when">Due {claim.due}</time>}
      <span className="cs-oy-what">{claim.what}</span><span className="cs-oy-grp">{claim.by} put this on you · {claim.group}</span>
      <div className="cs-oy-act">{said(claim.id) ?? <>
        <button className="cs-btn sm go" disabled={busy} onClick={() => run(gone, 'Yours now', () => claimOnYouAction(claim.scope, claim.number, true))}>It&apos;s mine</button>
        <button className="cs-btn sm" disabled={busy} onClick={() => run(gone, 'Handed back', () => claimOnYouAction(claim.scope, claim.number, false))}>Not mine</button>{note(claim.id)}</>}</div>
    </>);
  };

  const member = view.mine.length > 0, waiting = view.count + view.claims.length;
  // Joined groups first, in the order On you has them (a group inside another after it), then clubs not joined.
  const ordered = [...groups.filter(group => group.joined), ...groups.filter(group => !group.joined)];
  return <div className="cs-oy-pair cs-dock-oy" ref={box} onClick={open === 'pick' ? shut : undefined}>
    <Switcher groups={ordered} path={path} last={last} money={money} open={open === 'pick'} setOpen={now => setOpen(now ? 'pick' : null)} member={member} />
    {member && <div className="cs-oy">
    <button className="cs-dock-item cs-oy-pill" aria-expanded={open === 'oy'} aria-controls="cs-oy-panel" onClick={() => setOpen(open === 'oy' ? null : 'oy')}><span>On you</span>{waiting > 0 && <span className="cs-oy-n" key={waiting}>{waiting}</span>}</button>
    {open === 'oy' && <div className="cs-oy-drop" id="cs-oy-panel" role="region" aria-label="On you" onClick={shut}>
      <div className="cs-oy-head"><h2>On you</h2>{view.count > 0 && <span className="cs-oy-n">{view.count}</span>}
        {view.groups.length > 0 && <button className="cs-btn sm" aria-expanded={asking} onClick={() => setAsking(!asking)}>{asking ? 'Close' : 'Ask a group'}</button>}</div>
      {asking && <AskLine groups={view.groups} onAsked={() => setAsking(false)} />}
      {rows.length + claims.length > 0 ? <ul className="cs-oy-list">{claims.map(hand)}{rows.map(ask)}</ul> : <p className="cs-oy-none">Nothing is waiting on you.</p>}
      {view.more > 0 && <p className="cs-oy-more">{view.more} more after these</p>}
    </div>}
    </div>}
    {going.length > 0 && <><span className="cs-dock-label">You are going</span>{going.map(each => <Link key={each.id} className="cs-dock-item" href={each.href}><i className="cs-dock-mk" aria-hidden="true">{each.title.trim().slice(0, 1).toUpperCase()}</i><span>{each.title}<small>{[each.when, each.place].filter(Boolean).join(', ')}</small></span></Link>)}</>}
  </div>;
}

// A session is Suggest something (openspec tool-members, spec my-groups): a headcount that needs a host, open until it starts.
const KINDS = [['done', 'Something to do'], ['one', 'Pick one'], ['text', 'Written answer'], ['session', 'Suggest something']] as const;
/** "at least 4" or "4+" in a suggested session: its fewest number, and the line without it. */
const leastOf = (title: string) => { const found = /\s*(?:,\s*)?(?:at least (\d{1,2})|(\d{1,2})\+)(?:\s*people)?/i.exec(title), n = found ? Number(found[1] ?? found[2]) : 0;
  return n >= 2 && n <= 50 ? { least: n, what: title.replace(found![0], '').trim() } : { least: 0, what: title }; };
type AskKind = typeof KINDS[number][0];
/** "2026-11-20T23:59" as "Fri 20 Nov, 11:59pm". */
function dueWords(due: string) {
  const at = new Date(`${due}:00Z`), hour = at.getUTCHours(), minute = at.getUTCMinutes();
  return `${at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`;
}

/** Asking a group in one line, like posting a plan: the group, the kind and the date are read out of the sentence and shown. */
function AskLine({ groups, onAsked }: { groups: OnYouGroup[]; onAsked: () => void }) {
  const [text, setText] = useState(''), [kind, setKind] = useState<AskKind | null>(null), [options, setOptions] = useState(''), [message, setMessage] = useState(''), [busy, start] = useTransition();
  usePressWait(busy);
  const read = useMemo(() => {
    const tags = readDue(text, 'UTC', new Date()).tags, group = groups.find(each => tags.includes(each.tag)) ?? (groups.length === 1 ? groups[0] : null);
    return { group, ...readDue(text, group?.timezone ?? groups[0].timezone, new Date()) };
  }, [text, groups]);
  const guess: AskKind = /\b(which|vote|or)\b/i.test(read.title) ? 'one' : /\?$/.test(read.title) ? 'text' : 'done', now = kind ?? guess;
  const picks = options.split(',').map(part => part.trim()).filter(Boolean), { group, due, title } = read;
  const session = leastOf(title), ready = !!group && !!due && !!title && (now !== 'one' || picks.length >= 2);
  const tag = (group: OnYouGroup) => setText(`${text.replace(/\s*@[a-z0-9-]*/gi, '').trim()} @${group.tag}`.trim());
  const send = () => { if (group && due) start(async () => {
    const result = now === 'session' ? await suggestSessionAction(group.scope, { what: session.what, closesAt: due, ...(session.least ? { least: session.least } : {}) })
      : await askGroupAction(group.scope, { question: title, kind: now, closesAt: due, ...(now === 'one' ? { options: picks } : {}) });
    if (result.ok) { setText(''); setOptions(''); setKind(null); setMessage(now === 'session' ? `Suggested. It is in ${group.name}'s Open now, needing a host.` : `Asked. It is on the list of everyone in ${group.name}.`); setTimeout(onAsked, 1600); } else setMessage(result.message);
  }); };
  return <div className="cs-oy-ask">
    <textarea aria-label="Ask a group in one line" placeholder="upload your W8 by friday @group" rows={2} value={text} onChange={event => { setText(event.target.value); setMessage(''); }} />
    <div className="cs-oy-read" aria-live="polite"><span className="kind">{KINDS.find(each => each[0] === now)![1]}</span>
      {group ? <span>{group.name}</span> : <span className="miss">Which group? Type @</span>}{due ? <span>{now === 'done' ? 'Due' : now === 'session' ? 'On' : 'Closes'} {dueWords(due)}</span> : <span className="miss">By when?</span>}
      {now === 'session' && <>{session.least > 0 && <span>At least {session.least}</span>}<span>Needs a host</span></>}</div>
    <div className="cs-oy-pills" role="group" aria-label="Kind of answer">{KINDS.map(([key, label]) => <button key={key} aria-pressed={now === key} onClick={() => setKind(key)}>{label}</button>)}</div>
    {now === 'one' && <input aria-label="Options, separated by commas" placeholder="Options, separated by commas" value={options} onChange={event => setOptions(event.target.value)} />}
    {groups.length > 1 && <div className="cs-oy-pills" role="group" aria-label="Your groups">{groups.map(each => <button key={each.tag} aria-pressed={group === each} onClick={() => tag(each)}>@{each.tag}</button>)}</div>}
    <div className="cs-oy-act"><button className="cs-btn sm go" disabled={!ready || busy} onClick={send}>{now === 'session' ? 'Suggest it' : 'Ask the group'}</button>{message && <span className="cs-oy-note" role="status">{message}</span>}</div>
  </div>;
}
