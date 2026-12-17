'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { answerOnYouAction, askGroupAction, claimOnYouAction, interestOnYouAction, type OnYouResult } from '@/app/c/actions';
import { readDue } from '@/lib/campus/line';
import type { OnYouClaim, OnYouGroup, OnYouItem, OnYouView } from '@/lib/campus/on-you';
import { usePressWait } from '@/components/loading/press-wait';
import { Seal, type BarClub } from './club';
import type { BarGroup } from '@/lib/campus/bar-groups';
import { groupPath } from '@/lib/emba/group-path';
import { SeatsSmall } from '@/components/loading/seats';
import '@/app/c/on-you.css';

// On you and the person's groups, at the top of the side panel (openspec loop-on-you, then side-panel). Each group is a row
// that opens its page, with how many things in it wait on the person; the group whose page is open unfolds into its
// sections. On you is a counter, and behind it what the person's groups need from them, soonest first. A row is acted on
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

/** One of the person's groups as the side panel draws it. */
type DockGroup = { id: string; href: string; name: string; inside: boolean; picture: string | null; on: number; official: boolean; runs: boolean };
/** The group whose page is open: the deepest that holds the address. */
const currentOf = <T extends { href: string }>(groups: T[], path: string) => groups.filter(group => path === base(group.href) || path.startsWith(`${base(group.href)}/`)).sort((a, b) => b.href.length - a.href.length)[0];

/**
 * Groups in the side panel, each a row to its page with how many things in it wait on the person. Only the group whose page
 * is open unfolds into its sections (openspec side-panel, D4): the ones its head has (app/groups/suite-nav.tsx), Home first
 * for someone who runs it. Money and Games come last: they are known only once On you is read, so arriving they add a row
 * at the end and move nothing.
 */
function DockGroups({ list, current, path, money }: { list: DockGroup[]; current?: DockGroup; path: string; money: boolean }) {
  const sections = (group: DockGroup) => { const at = base(group.href);
    return ([group.runs && ['Home', `${at}/home`], ['Team', `${at}/team`], ['Members', at, `${at}/add`], group.runs && ['Tools', `${at}/tools`], money && [group.runs ? 'Money' : 'Dues', `${at}/money`], group.official && ['Games', `${at}/games`]]
      .filter(Boolean) as string[][]).map(([label, href, also]) => <Link key={label} href={href} aria-current={path === href || path === also ? 'page' : undefined}>{label}</Link>); };
  return list.map(group => <div key={group.id} className={`cs-dock-grp${group.inside ? ' in' : ''}`}>
    <Link className="cs-dock-item" href={group.href} aria-current={group.id === current?.id ? 'true' : undefined}>
      <i className="cs-dock-mk" aria-hidden="true">{group.picture
        // eslint-disable-next-line @next/next/no-img-element -- the group's drawn picture, served from /animals and cached
        ? <img src={group.picture} alt="" />
        : group.name.trim().slice(0, 1).toUpperCase()}</i>
      <span>{group.name}</span>{group.official && <Seal />}{group.on > 0 && <b className="cs-oy-n">{group.on}<span className="cs-gr-sr"> on you</span></b>}</Link>
    {group.id === current?.id && <nav className="cs-dock-sub" aria-label={`${group.name} sections`}>{sections(group)}</nav>}</div>);
}

/**
 * The side panel's top while On you is still being read: the person's groups as the bar already has them, so the panel
 * does not empty and fill again on every page. Counts, pictures and Money arrive with On you.
 */
export function OnYouWait({ groups }: { groups: BarGroup[] }) {
  const path = usePathname() ?? '';
  const list: DockGroup[] = groups.map(group => ({ id: group.id, href: `${groupPath(group.namespace, group.slug)}/team`, name: group.name, inside: group.depth > 0, picture: null, on: 0, official: false, runs: group.runs }));
  if (!list.length) return <SeatsSmall size={16} first />;
  return <div className="cs-oy-pair cs-dock-oy">
    <div className="cs-oy"><span className="cs-dock-item cs-oy-pill"><span>On you</span><SeatsSmall size={16} first /></span></div>
    <span className="cs-dock-label">Your groups</span><DockGroups list={list} current={currentOf(list, path)} path={path} money={false} />
    <Link className="cs-btn sm cs-dock-start" href="/groups/new">Start a group</Link>
  </div>;
}

export function OnYouPanel({ view, going = [], club = null, money = false }: { view: OnYouView; going?: Going[]; /** Dues are set up on this server, so a group has Money (Dues for a member). */ money?: boolean; /** The person's official clubs, the one opened last first: one they are on the list of and have not joined has a row too, to its Games. */ club?: BarClub | null }) {
  const [open, setOpen] = useState<'oy' | null>(view.claims.length > 0 ? 'oy' : null), [asking, setAsking] = useState(false), [busy, start] = useTransition();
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
  const current = currentOf(groups, path);
  const joined = groups.filter(group => group.joined), onList = groups.filter(group => !group.joined);
  return <div className="cs-oy-pair cs-dock-oy" ref={box}>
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
    {joined.length > 0 && <><span className="cs-dock-label">Your groups</span><DockGroups list={joined} current={current} path={path} money={money} /></>}
    {member && <Link className="cs-btn sm cs-dock-start" href="/groups/new">Start a group</Link>}
    {onList.length > 0 && <><span className="cs-dock-label">Official clubs</span><DockGroups list={onList} current={current} path={path} money={money} /></>}
    {going.length > 0 && <><span className="cs-dock-label">You are going</span>{going.map(each => <Link key={each.id} className="cs-dock-item" href={each.href}><i className="cs-dock-mk" aria-hidden="true">{each.title.trim().slice(0, 1).toUpperCase()}</i><span>{each.title}<small>{[each.when, each.place].filter(Boolean).join(', ')}</small></span></Link>)}</>}
  </div>;
}

const KINDS = [['done', 'Something to do'], ['one', 'Pick one'], ['text', 'Written answer']] as const;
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
  const ready = !!group && !!due && !!title && (now !== 'one' || picks.length >= 2);
  const tag = (group: OnYouGroup) => setText(`${text.replace(/\s*@[a-z0-9-]*/gi, '').trim()} @${group.tag}`.trim());
  const send = () => { if (group && due) start(async () => {
    const result = await askGroupAction(group.scope, { question: title, kind: now, closesAt: due, ...(now === 'one' ? { options: picks } : {}) });
    if (result.ok) { setText(''); setOptions(''); setKind(null); setMessage(`Asked. It is on the list of everyone in ${group.name}.`); setTimeout(onAsked, 1600); } else setMessage(result.message);
  }); };
  return <div className="cs-oy-ask">
    <textarea aria-label="Ask a group in one line" placeholder="upload your W8 by friday @group" rows={2} value={text} onChange={event => { setText(event.target.value); setMessage(''); }} />
    <div className="cs-oy-read" aria-live="polite"><span className="kind">{KINDS.find(each => each[0] === now)![1]}</span>
      {group ? <span>{group.name}</span> : <span className="miss">Which group? Type @</span>}{due ? <span>{now === 'done' ? 'Due' : 'Closes'} {dueWords(due)}</span> : <span className="miss">By when?</span>}</div>
    <div className="cs-oy-pills" role="group" aria-label="Kind of answer">{KINDS.map(([key, label]) => <button key={key} aria-pressed={now === key} onClick={() => setKind(key)}>{label}</button>)}</div>
    {now === 'one' && <input aria-label="Options, separated by commas" placeholder="Options, separated by commas" value={options} onChange={event => setOptions(event.target.value)} />}
    {groups.length > 1 && <div className="cs-oy-pills" role="group" aria-label="Your groups">{groups.map(each => <button key={each.tag} aria-pressed={group === each} onClick={() => tag(each)}>@{each.tag}</button>)}</div>}
    <div className="cs-oy-act"><button className="cs-btn sm go" disabled={!ready || busy} onClick={send}>Ask the group</button>{message && <span className="cs-oy-note" role="status">{message}</span>}</div>
  </div>;
}
