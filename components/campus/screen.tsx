'use client';

import Link from 'next/link';
import { SignInHere, type Door } from './sign-in-here';
import { QrCode } from './qr';
import { PrintStillMap } from './print-still-map';
import { LIVE } from '@/lib/qr';
import { useCallback, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { cantGoWithAction, changeCampusAction, starAction, checkInAction, faceAction, cancelPlanAction, goWithAction, imInAction, inviteAction, pickTimeAction, setTimeAction, joinAction, leaveAction, ownFaceAction, useCouponAction as markCouponUsed, useRewardAction as markRewardUsed, type ActResult } from '@/app/c/actions';
import type { BarGroup } from '@/lib/campus/bar-groups';
import { GroupLinks, TopBar } from './top-bar';
import type { BarClub } from './club';
import { animal, CUSTOM, NAMES, PHOTO } from '@/lib/campus/animals';
import { LEVELS } from '@/lib/campus/levels';
import { Kits } from './kit';
import { meant, pick, type Findable } from '@/lib/campus/search';
import { isSolo, landOf, rides, sectionAt, walkMinutes, type Point, type Section } from '@/lib/campus/sections';
import type { SwapCampus } from './swap';
import { Composer, type Picking, type Soon } from './composer';
import { WantAsks, Wants, type WantsData } from './wants';
import { Near } from './near';
import { AddSchools } from './add-schools';
import { OwnFace } from './own-face';
import { SaveFace } from './save-face';
import { InkBlot, InkMark, InkSparks, SchoolMark } from './ink-mark';
import { GetInk } from './join-plan';
import { rememberMe } from '@/components/loading/last-bar';
import { SeatsSmall, SeatsWord } from '@/components/loading/seats';
import { PicturesWait } from '@/components/loading/pictures-wait';
import './deal-card.css';
import './invite-panel.css';
import { INK_PAGE } from '@/lib/campus/ink';
import { IMPRINT_PAGE } from '@/lib/campus/imprint';
import type { Coupon, Face, Screen, Seat, Ticket, Tile as Pet } from '@/lib/campus/view';

// The campus screen, "This week" (design D16): one line of top bar, the search line, the count line, a sideways row of
// tickets whose details unfold beside them, and the rewards a person is earning. Ported from screen 1 of
// public/demo/mockups-campus-usecases.html. Everything it shows of other people was decided on the server (lib/campus/screen.ts).

const SAY = ['exercise', 'eat with people', 'study', 'startups', 'tonight'];
/** Places plans will also be listed from. Named beside the sources that work, and not pressable. */
const SOON = ['Luma', 'Posh'];
// A window this wide has room for the map beside the week (public/demo/mockups-campus-desktop.html). Narrower, the map is the "Near you" view.
const WIDE = '(min-width: 1100px)';
const wideNow = () => typeof matchMedia === 'function' && matchMedia(WIDE).matches;
const onWide = (changed: () => void) => { if (typeof matchMedia !== 'function') return () => {}; const query = matchMedia(WIDE); query.addEventListener('change', changed); return () => query.removeEventListener('change', changed); };
/** Runs a change as one move, where the browser can: each ticket travels to where it lands instead of the list being redrawn. */
/** Where the browser says you are, asked only when you check in at a known place. Null when it is off or refused: the server then says to turn it on. */
const whereNow = () => new Promise<{ lat: number; lon: number; accuracy: number } | null>(done => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return done(null);
  navigator.geolocation.getCurrentPosition(({ coords }) => done({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy }), () => done(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
});
/**
 * The section the person stands in, read only when the browser already allows location: this never asks
 * (openspec campus-deals, design D4). Null until known, and when it is not allowed, so a deal waits rather than pops in and out.
 */
function useStandingIn(land: Section[] | null, wanted: boolean): string | null {
  const [standing, setStanding] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted || !land || typeof navigator === 'undefined' || !navigator.permissions?.query || !navigator.geolocation) return;
    let live = true;
    navigator.permissions.query({ name: 'geolocation' }).then(state => {
      if (live && state.state === 'granted') navigator.geolocation.getCurrentPosition(({ coords }) => { if (live) setStanding(sectionAt(land, [coords.longitude, coords.latitude])?.id ?? null); }, () => {}, { maximumAge: 60000, timeout: 10000 });
    }, () => {});
    return () => { live = false; };
  }, [land, wanted]);
  return standing;
}
function glide(change: () => void) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || typeof document.startViewTransition !== 'function') change(); else document.startViewTransition(() => flushSync(change));
}
const Pin = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.800 8 14 8 14z" /><circle cx={8} cy={6.5} r={1.5} /></svg>;
/** The admin's star on a starred plan (lib/campus/star.ts). No words: it is the campus's pick, never a paid place. */
const STAR_LOOK: React.CSSProperties = { display: 'inline-block', width: '1.1em', height: '1.1em', marginLeft: 7, padding: 3, verticalAlign: '-0.16em', borderRadius: '50%', background: 'var(--cs-third)', fill: 'var(--cs-ink)' };
const Star = () => <svg className="cs-star" style={STAR_LOOK} viewBox="0 0 24 24" role="img" aria-label="Starred"><path d="M12 2.8l2.75 5.9 6.45.75-4.8 4.4 1.3 6.35L12 17l-5.7 3.2 1.3-6.35-4.8-4.4 6.45-.75z" /></svg>;
const Chevron = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" /></svg>;

export function FaceDot({ face, className = '' }: { face: Face; className?: string }) {
  const cls = `cs-face ${face.photo?.startsWith('/animals/') ? 'pet' : ''} ${face.here ? 'here' : ''} ${className}`.replace(/\s+/g, ' ').trim(), who = face.me ? 'You' : face.first;
  // Someone with a plan sits on a blot of their own, not a plain circle, Ink+ with sparks round it, and the name says which.
  const name = face.plan !== 'free' ? `${who}, ${face.me ? 'you have' : 'has'} ${face.plan === 'plus' ? 'Ink+' : 'Ink'}` : who;
  // eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals, or the sign-in account's photo at its own address
  // Pointed at, it is named with its school by one tag for the page (components/campus/face-tag.tsx), not the browser's slow title.
  const tag = { 'data-who': who, 'data-school': face.school?.name, 'data-school-kit': face.school?.slug };
  const dot = face.photo ? <img className={cls} src={face.photo} alt={name} {...tag} /> : <i className={cls} role="img" aria-label={name} {...tag}>{who.slice(0, 1).toUpperCase()}</i>;
  return face.plan !== 'free' ? <span className="cs-inked"><InkBlot seed={`${face.first}${face.photo ?? ''}`} />{dot}{face.plan === 'plus' && <InkSparks />}</span> : dot;
}
const Stack = ({ faces }: { faces: Face[] }) => faces.length ? <span className="cs-stack">{faces.slice(0, 6).map((face, at) => <FaceDot key={at} face={face} />)}</span> : null;
export const Tile = ({ top, big, met = false, open = false }: { top: string; big: string; met?: boolean; /** A plan whose time is not set: "?" in red. */ open?: boolean }) => <span className={`cs-tile ${met ? 'met' : ''} ${open ? 'open' : ''}`}><small>{top}</small><b>{big}</b></span>;
/** One wedge per step needed; a wedge lights for each step done. */
function Gauge({ have, need }: { have: number; need: number }) {
  const around = 2 * Math.PI * 12, part = around / need, gap = need > 1 ? 2.2 : 0;
  return <svg className="cs-gauge" viewBox="0 0 30 30" aria-hidden="true">{Array.from({ length: need }, (_, at) => <circle key={at} className={at < have ? 'lit' : ''} cx={15} cy={15} r={12} strokeDasharray={`${part - gap} ${around - part + gap}`} strokeDashoffset={-at * part} />)}</svg>;
}
/** The time now, to the second, for showing a reward at the counter. Empty until the page is in the browser. */
function Clock() {
  const [now, setNow] = useState('');
  useEffect(() => { const tick = () => setNow(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })); tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer); }, []);
  return <time>{now}</time>;
}

function Seats({ seats }: { seats: Seat[] }) {
  const firstEmpty = seats.findIndex(seat => !seat.taken);
  return <span className="cs-seats">{seats.map((seat, at) => seat.face ? <FaceDot key={at} face={seat.face} />
    : <i key={at} className={`cs-seat ${seat.taken ? 'taken' : ''} ${seat.here ? 'here' : ''} ${at === firstEmpty ? 'next' : ''}`} role="img" aria-label={seat.taken ? 'A seat someone has taken' : seat.yours ? 'An empty seat, yours if you join' : 'An empty seat'} />)}</span>;
}

type Pane = 'more' | 'invite';
export type ScreenProps = { screen: Screen; /** The person's groups, for the top bar. */ groups?: BarGroup[]; /** The person's official clubs, for the top bar's pill. */ club?: BarClub | null; signInHref: string; /** What the bar's "Sign in" opens over the page. */ door?: Door; openId?: string | null; signOut?: ReactNode; /** The "On you" counter (openspec loop-on-you), read on the server beside the week. */ onYou?: ReactNode; /** The bar codes of deals the person is in (app/c/bar-code.tsx): a pill at the end of the search line. */ code?: ReactNode; /** The campuses of this school, when it has more than one. */ swap?: SwapCampus[]; /** An event page link to start a plan from: the posting panel opens with it (the browser extension's "Finish in Loopd"). */ postLink?: string | null;
  /** Wants and the asks on them (openspec conditional-intents), when that migration has run. */ wants?: WantsData | null };

export function CampusScreen({ screen, groups, club = null, signInHref, door, openId = null, signOut = null, onYou = null, code = null, swap, postLink = null, wants = null }: ScreenProps) {
  const { campus, viewer, tickets, earning, live } = screen;
  const [typed, setTyped] = useState(''), [view, setView] = useState<'best' | 'people' | 'all' | 'near'>('best');
  const [open, setOpen] = useState<{ id: string; pane: Pane; fresh: boolean } | null>(openId ? { id: openId, pane: 'more', fresh: false } : null);
  const [entering, setEntering] = useState(false), [message, setMessage] = useState(''), [copied, setCopied] = useState(false), [showing, setShowing] = useState<string | null>(null);
  const [busy, start] = useTransition(), [posting, setPosting] = useState(!!postLink && !!screen.viewer);
  const rail = useRef<HTMLDivElement>(null), [ends, setEnds] = useState({ left: true, right: true });

  // "Near you" is the week on a map (components/campus/near.tsx), for a campus whose sections are drawn. It searches as "Best for you" does.
  const land = useMemo(() => landOf(campus.slug), [campus.slug]);
  // On a wide window the map is always there, beside the week, so "Near you" is not a view of its own.
  const wide = useSyncExternalStore(onWide, wideNow, () => false) && !!land, near = !wide && view === 'near' && !!land;
  // Wide: the ticket that is on, on the map and in the list. Not chosen yet, or no longer in the list, it is the first one with a spot; `null` is "none", by choice.
  const [sel, setSel] = useState<string | null | undefined>(undefined), [hot, setHot] = useState<string | null>(null), [you, setYou] = useState<Point | null>(null);
  const srcs = useRef<HTMLDivElement>(null);
  // "People" is the plans people posted, alone, in the list and on the map (openspec campus-plan-place-and-time, design D7).
  const only = view === 'people';
  const picked = useMemo(() => {
    const found = pick(tickets.filter(ticket => !only || ticket.member).map((ticket): Findable => ({ id: ticket.id, title: ticket.title, host: ticket.by, place: ticket.place, source: ticket.source, words: ticket.words, pull: ticket.pull })), typed, view === 'all' ? 'all' : 'best', campus.listSource);
    // The admin's starred plans go first in Best for you and People (and Near you, which lists as Best for you does), in the order they already had.
    if (view === 'all') return found;
    const stars = new Set(tickets.filter(ticket => ticket.starred).map(ticket => ticket.id)), first = [...found.best, ...found.rest].filter(id => stars.has(id));
    return first.length ? { ...found, best: [...first, ...found.best.filter(id => !stars.has(id))], rest: found.rest.filter(id => !stars.has(id)) } : found;
  }, [tickets, typed, view, only, campus.listSource]);
  // While posting where places are required: what the panel has picked and shows, and a dot pressed on the map.
  const [picking, setPicking] = useState<Picking>({ tag: null, shown: [] }), [mapPick, setMapPick] = useState<{ tag: string; n: number } | null>(null);
  // The line being typed, kept while the panel moves between the list and the map on a phone.
  const [draft, setDraft] = useState(postLink ? `${postLink} ` : '');
  const keep = useCallback((text: string) => setDraft(text), []);
  // The time a poster pressed in "Pick a time", by plan, over the one most marked.
  // The number on each event's Go with stepper, before it is pressed (openspec events-across-cornell, design D5).
  const [fewest, setFewest] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<Record<string, string | undefined>>({}), [cancelling, setCancelling] = useState<string | null>(null);
  const pickSpot = useCallback((tag: string) => setMapPick(was => ({ tag, n: (was?.n ?? 0) + 1 })), []);
  const byId = useMemo(() => new Map(tickets.map(ticket => [ticket.id, ticket])), [tickets]);
  const shown = [...picked.best, ...picked.rest], opened = open && shown.includes(open.id) ? byId.get(open.id) ?? null : null;
  /** A plan opens over the page, from the right (public/demo/mockups-invite-panel.html, A), never beside its ticket: Invite and Details alike. */
  const inviting = !!opened && open!.pane === 'invite' && !!opened.mine;
  useEffect(() => { if (!opened) return; const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(null); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [opened]);
  const onMap = useMemo(() => { const left = new Set([...picked.best, ...picked.rest]); return tickets.filter(ticket => ticket.map && left.has(ticket.id)); }, [tickets, picked]);
  /** Whether a spot lies in one of the campus's sections. A plan at a place off the map is shown at that place alone, and only when it is picked. */
  const drawn = (spot: { lon: number; lat: number } | null | undefined) => !!spot && !!land && !!sectionAt(land, [spot.lon, spot.lat]);
  // In New York the list beside the map follows the map (public/demo/mockups-map-ring.html): it holds the section on screen.
  // Where you stand it also holds what has no spot, or a spot off the map; the stops next door show only as counts on the board.
  const [seeing, setSeeing] = useState<{ view: string; standing: string } | null>(null);
  const onView = useCallback((view: string, standing: string) => setSeeing(was => was?.view === view && was.standing === standing ? was : { view, standing }), []);
  const follow = wide && !!land && rides(land) && !!seeing, sectionOf = (id: string) => { const spot = byId.get(id)?.map; return spot && land ? sectionAt(land, [spot.lon, spot.lat])?.id ?? null : null; };
  const atHome = !!seeing && (seeing.view === seeing.standing || isSolo(seeing.view));
  const inSight = (id: string) => !follow || (sectionOf(id) ?? (atHome ? seeing!.standing : null)) === (atHome ? seeing!.standing : seeing!.view);
  // A deal is in the week list only for someone standing in its section (openspec campus-deals, design D4). The map shows it in its section to anyone.
  const standing = useStandingIn(land, useMemo(() => tickets.some(ticket => ticket.deal), [tickets]));
  const nearDeal = (id: string) => !byId.get(id)?.deal || (!!standing && sectionOf(id) === standing);
  const listBest = picked.best.filter(id => inSight(id) && nearDeal(id)), listRest = picked.rest.filter(id => inSight(id) && nearDeal(id));
  const rowBest = picked.best.filter(nearDeal), rowRest = picked.rest.filter(nearDeal), none = picked.nothing || (!rowBest.length && !rowRest.length);
  const seenName = follow ? land!.find(each => each.id === (atHome ? seeing!.standing : seeing!.view))?.name ?? '' : '';
  // Until the map has said which section it shows, New York lights nothing, so the map is not pulled next door before it starts.
  const pool = wide && land && rides(land) ? follow ? [...listBest, ...listRest] : [] : shown;
  const lit = !wide || sel === null ? null : sel && shown.includes(sel) ? sel : pool.find(id => drawn(byId.get(id)?.map)) ?? null;
  // The ink thumb of the sources sits under the one that is on.
  useLayoutEffect(() => {
    const bar = srcs.current;
    if (!bar) return;
    const put = () => { const on = bar.querySelector<HTMLElement>('[aria-pressed=true]'); if (on) { bar.style.setProperty('--x', `${on.offsetLeft}px`); bar.style.setProperty('--w', `${on.offsetWidth}px`); } };
    put(); addEventListener('resize', put); document.fonts?.ready.then(put);
    return () => removeEventListener('resize', put);
  }, [wide, view]);

  const measure = () => { const row = rail.current; if (row) setEnds({ left: row.scrollLeft < 8, right: row.scrollLeft > row.scrollWidth - row.clientWidth - 8 }); };
  useEffect(() => { measure(); addEventListener('resize', measure); return () => removeEventListener('resize', measure); }, [shown.length, opened?.id]);
  // A ticket that was just opened is brought to the left edge, so its panel has the room.
  useEffect(() => {
    const row = rail.current, card = open?.fresh ? row?.querySelector<HTMLElement>('.cs-ev.open') : null;
    // Wide: the list runs down, and the panel opens under its ticket.
    if (row && card && wide) (row.querySelector('.cs-sheet') ?? card).scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    else if (row && card) row.scrollTo?.({ left: row.scrollLeft + card.getBoundingClientRect().left - row.getBoundingClientRect().left - 6, behavior: 'smooth' });
  }, [open, wide]);

  // Plans that carry a tag, for the posting panel: a person typing that tag can look at one, and join it instead.
  const soon = useMemo(() => tickets.filter(ticket => ticket.tags.length).map((ticket): Soon => ({ id: ticket.id, tags: ticket.tags, title: ticket.title, day: ticket.day, time: ticket.time, mine: !!ticket.mine,
    who: ticket.known.length ? `${ticket.known[0].first}${ticket.going > 1 ? ` and ${ticket.going - 1} ${ticket.going === 2 ? 'other' : 'others'}` : ''}` : `${ticket.going} going` })), [tickets]);
  /** The "+" opens the posting panel at the start of the row, and closes it. */
  const togglePost = () => { setOpen(null); setMessage(''); setPosting(now => !now); rail.current?.scrollTo?.({ left: 0, behavior: 'smooth' }); };

  const show = (id: string, pane: Pane) => { setCopied(false); setPosting(false); setOpen(now => now?.id === id && now.pane === pane ? null : { id, pane, fresh: true }); };
  const search = (next: string) => { setTyped(next); setOpen(null); setEntering(true); rail.current?.scrollTo?.({ left: 0, top: 0 }); };
  /** Wide: a stamp pressed on the map picks its ticket, and the list brings that ticket into view. */
  const pickOnMap = (id: string | null) => { setSel(id); if (id) requestAnimationFrame(() => rail.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })); };
  /** Runs an action; a signed-out caller is sent to sign in and back. */
  // Which control was pressed: it alone holds the small one while the answer comes; the rest are only disabled (openspec loop-loading-seats, design D5).
  const [pressed, setPressed] = useState<string | null>(null);
  /** What a control says: its own words, with the small one before them while its own press is being answered. */
  const say = (key: string, label: ReactNode, plate = true) => <SeatsWord on={busy && pressed === key} word={label} plate={plate}>{label}</SeatsWord>;
  // A press that almost never fails (I'm in, Join, an invite) shows its answer at once and holds no loader: `flipped` is
  // its key until the server has answered, and goes back by itself if the server says no.
  const [flipped, flip] = useOptimistic<string | null>(null);
  const run = (key: string, action: () => Promise<ActResult>, after?: () => void, flips = false) => start(async () => {
    setMessage(''); setPressed(key); if (flips) flip(key);
    const result = await action();
    if (result.ok) after?.(); else if (result.signIn) location.assign(signInHref); else setMessage(result.message);
  });

  const action = (ticket: Ticket) => {
    if (flipped === `in ${ticket.id}` || flipped === `join ${ticket.id}`) return <span className="cs-pill hot">You&rsquo;re in</span>;
    if (!viewer) return ticket.action ? <Link className="cs-btn sm go" href={signInHref}>{ticket.action === 'register' ? 'Register' : ticket.action === 'go' ? 'Go with' : ticket.action === 'join' ? 'Join' : "I'm in"}</Link> : null;
    switch (ticket.action) {
      case 'in': return <button className="cs-btn sm go" disabled={busy} aria-busy={busy && pressed === `in ${ticket.id}`} onClick={() => run(`in ${ticket.id}`, () => imInAction(ticket.id), ticket.timeOpen ? undefined : () => setOpen({ id: ticket.id, pane: 'invite', fresh: true }), true)}>I&rsquo;m in</button>;
      case 'join': return <button className="cs-btn sm go" disabled={busy} aria-busy={busy && pressed === `join ${ticket.id}`} onClick={() => run(`join ${ticket.id}`, () => joinAction(ticket.joinToken!), undefined, true)}>Join</button>;
      case 'register': return <button className="cs-btn sm go" onClick={() => setOpen({ id: ticket.id, pane: 'more', fresh: open?.id !== ticket.id })}>Register</button>;
      case 'go': return <button className="cs-btn sm go" onClick={() => setOpen({ id: ticket.id, pane: 'more', fresh: open?.id !== ticket.id })}>{ticket.go?.mine != null ? `If ${ticket.go.mine} go` : 'Go with'}</button>;
      case 'checkin': return <button className="cs-btn sm go" disabled={busy} aria-busy={busy && pressed === `checkin ${ticket.id}`} onClick={() => run(`checkin ${ticket.id}`, async () => checkInAction(ticket.id, ticket.map ? await whereNow() : null))}>{say(`checkin ${ticket.id}`, 'Check in')}</button>;
      case 'use': return <button className="cs-btn sm go" disabled={busy} aria-busy={busy && pressed === `use ${ticket.id}`} onClick={() => run(`use ${ticket.id}`, () => markRewardUsed(ticket.id))}>{say(`use ${ticket.id}`, 'Mark as used')}</button>;
      default: return ticket.status ? <span className={`cs-pill ${ticket.status.startsWith('Used') ? 'yes' : 'hot'}`}>{ticket.status}</span> : null;
    }
  };

  const stub = (ticket: Ticket) => {
    const { stub: deal } = ticket, inviting = open?.id === ticket.id && open.pane === 'invite';
    const act = <span className="cs-act">{viewer?.admin && ticket.home && <button className="cs-btn sm" disabled={busy} aria-pressed={ticket.starred} aria-busy={busy && pressed === `star ${ticket.id}`} onClick={() => run(`star ${ticket.id}`, () => starAction(ticket.id))}>{say(`star ${ticket.id}`, ticket.starred ? 'Unstar' : 'Star', false)}</button>}{viewer && ticket.mine && !ticket.status?.startsWith('Used') && <button className="cs-btn sm" aria-expanded={inviting} onClick={() => show(ticket.id, 'invite')}>{inviting ? 'Close' : 'Invite'}</button>}{action(ticket)}</span>;
    // A deal's card already says what it is and who gives it, above (design D6): the stub keeps only the seats and where they stand.
    if (deal.kind === 'group') return <div className={`cs-mech ${deal.state === 'met' ? 'met' : deal.state === 'near' ? 'near' : ''}`}><Seats seats={deal.seats} /><div className="cs-what">{!ticket.deal && <><small>Group reward from {deal.giver}</small><b>{deal.text}</b></>}<span>Group of {deal.need} · {deal.say}</span></div>{act}</div>;
    if (deal.kind === 'building') return <div className="cs-mech"><span className="cs-pips" role="img" aria-label={`${deal.done} of ${deal.need}`}>{Array.from({ length: deal.need }, (_, at) => <i key={at} className={at < deal.done ? 'lit' : at === deal.done ? 'next' : ''} />)}</span><div className="cs-what"><small>Builds with activity, from {deal.giver}</small><b>{deal.text}</b><span>{deal.say}</span></div><Stack faces={deal.faces} />{act}</div>;
    return <div className="cs-mech none"><Stack faces={deal.faces} /><div className="cs-what"><span>{deal.say}</span></div>{act}</div>;
  };

  /**
   * "When works?" on a plan posted with no time (public/demo/mockups-map-time.html). People in it mark the times that work,
   * one press each; its poster sees who marked which, the time most marked lit, and sends one. Nothing is set until they do.
   */
  const when = (ticket: Ticket) => {
    const open = ticket.timeOpen!, top = Math.max(0, ...open.times.map(time => time.count));
    const lit = chosen[ticket.id] ?? (top ? open.times.find(time => time.count === top)!.at : null), label = open.times.find(time => time.at === lit)?.label ?? '';
    const mini = (faces: Face[], count: number) => <span className="mini">{faces.length ? faces.slice(0, 3).map((face, n) => <FaceDot key={n} face={face} />) : <em>{count ? count : 'nobody'}</em>}</span>;
    if (!open.times.length) return <p className="cs-sent">{open.poster ? 'No time is left today. Change this plan to give it one.' : 'No time is left to pick today.'}</p>;
    return <div className="cs-when">
      <b>{open.poster ? 'Pick a time' : 'When works for you?'}<small>{open.poster ? `${open.answered} of ${open.of} have answered` : `${ticket.day} · ${ticket.by?.replace('Posted by ', '') ?? 'The poster'} picks once people answer`}</small></b>
      <div className="times">{open.times.map(time => open.poster
        ? <button key={time.at} className={`t ${time.at === lit ? (chosen[ticket.id] ? 'pick' : 'best') : ''}`} aria-pressed={time.at === lit} onClick={() => setChosen(was => ({ ...was, [ticket.id]: was[ticket.id] === time.at ? undefined : time.at }))}>{time.label}{mini(time.faces, time.count)}</button>
        : <button key={time.at} className="t" aria-pressed={time.mine} disabled={busy} onClick={() => run(`time ${ticket.id}`, () => pickTimeAction(ticket.id, time.at))}>{time.label}{mini(time.faces, time.count)}</button>)}</div>
      {open.poster && <div className="send"><span className="cs-note">{lit ? `${(open.times.find(time => time.at === lit)?.count ?? 0) + 1} of ${open.of + 1} can make ${label}, you included.` : 'Nobody has answered yet.'}</span>
        <button className="cs-btn sm go" disabled={busy || !lit} onClick={() => run(`send ${ticket.id}`, () => setTimeAction(ticket.id, lit!))}>{say(`send ${ticket.id}`, `Send ${label}`.trim())}</button></div>}
    </div>;
  };

  const card = (ticket: Ticket, at: number) => {
    const isOpen = opened?.id === ticket.id, details = isOpen && open!.pane === 'more';
    const spot: Point | null = wide && ticket.map ? [ticket.map.lon, ticket.map.lat] : null;
    return <article key={ticket.id} data-id={ticket.id} className={`cs-ev ${isOpen ? 'open' : ''} ${lit === ticket.id ? 'sel' : ''} ${wide && hot === ticket.id ? 'hov' : ''}`} style={{ '--i': at, ...(wide && { viewTransitionName: `ev-${ticket.id.replace(/[^a-zA-Z0-9_-]/g, '')}` }) } as React.CSSProperties}
      onMouseEnter={wide ? () => setHot(ticket.id) : undefined} onMouseLeave={wide ? () => setHot(null) : undefined}
      onClick={event => { if ((event.target as HTMLElement).closest('button, a, input')) return; if (wide) setSel(ticket.id); else show(ticket.id, 'more'); }}>
      {/* A plan with its own page is one link, the whole card (as Partiful's cards are), with that page's picture on top; no Details. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- one fixed picture, already sized */}
      {ticket.home && <>{ticket.cover && <img className="cs-cover" src={ticket.cover} alt="" />}<Link className="cs-hit" href={ticket.home} aria-label={ticket.title} /></>}
      <div className="cs-top"><Tile top={ticket.day} big={ticket.time} open={!!ticket.timeOpen} met={ticket.stub.kind === 'group' && ticket.stub.state === 'met'} />
        {/* A deal leads with the deal (public/demo/mockups-campus-deals-real.html): its line, then who it is for and until when, then the place alone. */}
        <div className="cs-body"><h3>{ticket.title}{ticket.starred && <Star />}</h3>{ticket.deal && <div className="cs-deal"><strong>{ticket.deal.line}</strong><span><b>Deal · {ticket.deal.need}+ of you</b>{ticket.deal.until}</span></div>}
          <p>{ticket.source && <span className="cs-pill src">{ticket.source}</span>}{ticket.tags.map(tag => <b key={tag} className="cs-at">@{tag}</b>)}{(ticket.deal ? [ticket.place] : [ticket.by, ticket.place]).filter(Boolean).join(' · ')}</p></div>
        {spot && <span className="cs-walk"><Pin />{!drawn(ticket.map) ? 'Off the map' : you ? `${walkMinutes(you, spot)} min walk` : 'On the map'}</span>}
        {!ticket.home && <button className="cs-more" aria-expanded={details} aria-label={details ? 'Close' : 'Details'} onClick={() => { if (wide) setSel(ticket.id); show(ticket.id, 'more'); }}><span>{details ? 'Close' : 'Details'}</span><Chevron /></button>}</div>
      {ticket.mine && ticket.timeOpen && when(ticket)}{ticket.setBy && <p className="cs-sent">{ticket.setBy}</p>}
      {stub(ticket)}
    </article>;
  };

  const more = (ticket: Ticket) => {
    const map = ticket.map;   // Details opens over the page now, so its place is shown even where the big map is beside the week
    const people = ticket.mine ? ticket.mine.members.filter(face => !face.me).map(face => ({ ...face, why: face.here ? 'Checked in' : 'In your group' })) : ticket.known;
    return <div className={`cs-regp ${map ? '' : 'wide'}`}><div className="cs-regd">
      {ticket.about && <p>{ticket.about}</p>}
      {ticket.how && <p className="how"><b>How it unlocks</b>{ticket.how}</p>}
      <ul className="cs-facts"><li><b>{ticket.day}, {ticket.time}</b>{ticket.ends ?? 'No end time given'}</li>
        {ticket.by && <li><b>{ticket.by}</b>{ticket.source ? `Listed on ${ticket.source}` : ticket.going ? `${ticket.going} going` : 'Nobody is in yet'}</li>}
        {!map && ticket.place && <li><b>{ticket.place}</b>Where</li>}
        {ticket.page && <li><b><a className="cs-btn sm" href={ticket.page} target="_blank" rel="noopener noreferrer nofollow">Open on {ticket.source ?? 'its page'}</a></b>Register there</li>}
        {viewer?.admin && <li><b><button className="cs-btn sm" disabled={busy} aria-pressed={ticket.starred} aria-busy={busy && pressed === `star ${ticket.id}`} onClick={() => run(`star ${ticket.id}`, () => starAction(ticket.id))}>{say(`star ${ticket.id}`, ticket.starred ? 'Unstar' : 'Star', false)}</button></b>Only you see this. Starred plans go first in the week.</li>}
        {ticket.link && <li><b><a href={ticket.link} target="_blank" rel="noopener noreferrer nofollow">{ticket.link.slice('https://'.length).split('/')[0]}</a></b>Event page</li>}
        {people.map((face, at) => <li className="who" key={at}><FaceDot face={face} /><span><b>{face.first}</b>{face.why}</span></li>)}</ul></div>
      {map && <figure className="cs-map"><PrintStillMap key={`${map.lat},${map.lon}`} className="cs-still" at={[map.lat, map.lon]} venue={map.name} title={map.name} /><figcaption><b>{map.name}</b>{ticket.place !== map.name ? ticket.place : ''}</figcaption></figure>}
      <div className="cs-regact">{ticket.mine && ticket.action !== 'go' ? <>
          <small>{ticket.mine.registered ? 'You are registered, in Loopd. ' : 'You are in. '}A reward only unlocks for people who check in together, so bring them.{' '}
            {ticket.mine.canEdit && <Link className="quiet" href={`/c/${campus.slug}/post?plan=${ticket.id}`}>Change this plan</Link>}{' '}
            {/* The poster takes their plan back rather than leaving it: a second press says yes, and it leaves the list for everyone. */}
            {ticket.mine.canCancel ? <button className="quiet" disabled={busy} aria-busy={busy && pressed === `cancel ${ticket.id}`} onClick={() => cancelling === ticket.id ? run(`cancel ${ticket.id}`, () => cancelPlanAction(ticket.id), () => { setCancelling(null); setOpen(null); }) : setCancelling(ticket.id)}>
              {say(`cancel ${ticket.id}`, cancelling === ticket.id ? (ticket.mine.members.length > 1 ? `Yes, cancel it for all ${ticket.mine.members.length}` : 'Yes, cancel it') : 'Cancel this plan', false)}</button>
            : ticket.go ? <button className="cs-btn sm" disabled={busy} aria-busy={busy && pressed === `cant ${ticket.id}`} onClick={() => run(`cant ${ticket.id}`, () => cantGoWithAction(ticket.id))}>{say(`cant ${ticket.id}`, 'Can’t', false)}</button>
            : ticket.mine.canLeave && <button className="quiet" disabled={busy} aria-busy={busy && pressed === `leave ${ticket.id}`} onClick={() => run(`leave ${ticket.id}`, () => leaveAction(ticket.id))}>{say(`leave ${ticket.id}`, 'Leave', false)}</button>}</small>
          <button className="cs-btn go" onClick={() => show(ticket.id, 'invite')}>Invite people</button></>
        : ticket.action === 'go' && ticket.go ? goWith(ticket, ticket.go)
        : ticket.action === 'register' ? <><small>Loopd keeps your registration here, so the people you know can see you are going. {ticket.source ?? 'The organizer'} is not told: if the event asks you to register with them, do that too.</small>
          {viewer ? <button className="cs-btn go" disabled={busy} aria-busy={busy && pressed === `in ${ticket.id}`} onClick={() => run(`in ${ticket.id}`, () => imInAction(ticket.id), () => setOpen({ id: ticket.id, pane: 'invite', fresh: false }))}>{say(`in ${ticket.id}`, 'Register me')}</button> : <Link className="cs-btn go" href={signInHref}>Register me</Link>}</>
        : ticket.action === 'join' ? <><small>You were sent a link to a group going to this.</small>{action(ticket)}</> : null}</div></div>;
  };

  /**
   * Go with people (openspec events-across-cornell, design D5): "I'd go if at least N" and Count me in. Only the viewer
   * sees their number; everyone sees how many would go.
   */
  const goWith = (ticket: Ticket, go: NonNullable<Ticket['go']>) => {
    const n = fewest[ticket.id] ?? go.mine ?? 2, set = (to: number) => setFewest(was => ({ ...was, [ticket.id]: Math.min(50, Math.max(2, to)) }));
    return <><small>{go.mine != null ? `You’d go if at least ${go.mine} go. ` : ''}{go.would ? `${go.would} would go.` : 'Nobody has pressed it yet.'} You go once enough are in at your number, which only you see.</small>
      {viewer ? <div className="cs-step"><span>I’d go if at least</span>
          <button className="cs-btn sm" aria-label="One fewer" disabled={busy || n <= 2} onClick={() => set(n - 1)}>−</button><b aria-live="polite">{n}</b>
          <button className="cs-btn sm" aria-label="One more" disabled={busy || n >= 50} onClick={() => set(n + 1)}>+</button>
          <button className="cs-btn go" disabled={busy} aria-busy={busy && pressed === `go ${ticket.id}`} onClick={() => run(`go ${ticket.id}`, () => goWithAction(ticket.id, n))}>{say(`go ${ticket.id}`, go.mine != null ? 'Change' : 'Count me in')}</button>
          {go.mine != null && <button className="cs-btn sm" disabled={busy} aria-busy={busy && pressed === `cant ${ticket.id}`} onClick={() => run(`cant ${ticket.id}`, () => cantGoWithAction(ticket.id))}>{say(`cant ${ticket.id}`, 'Can’t', false)}</button>}</div>
        : <Link className="cs-btn go" href={signInHref}>Go with people</Link>}</>;
  };

  const invite = (ticket: Ticket) => {
    // A plan with its own page (a deal) is shared as that page; any other plan as its group's link.
    const mine = ticket.mine!, path = ticket.home ?? `/o/${mine.token}`, link = typeof location === 'undefined' ? path : `${location.host}${path}`;
    return <><div className="cs-opts"><small>{mine.choices.length ? 'People you know' : 'Nobody you know is left to invite. Send the link.'}</small>
        {mine.choices.map(choice => { const key = `invite ${ticket.id} ${choice.personId}`, invited = flipped === key ? !choice.invited : choice.invited; return <button key={choice.personId} className="cs-who2" aria-pressed={invited} disabled={busy} onClick={() => run(key, () => inviteAction(ticket.id, choice.personId, !choice.invited), undefined, true)}>
          <FaceDot face={choice} /><span><b>{choice.first}</b>{choice.why}</span><em>{invited ? 'Invited' : 'Invite'}</em></button>; })}</div>
      <div className="cs-opts"><small>Or send a link. Anyone can also just show up with you and check in.</small><span className="cs-field">{link}</span>
        <button className="cs-opt" onClick={() => { navigator.clipboard?.writeText(new URL(path, location.origin).href).then(() => setCopied(true), () => setMessage('Copy the link from the box.')); }}>{copied ? 'Copied' : 'Copy link'}</button></div>
      {/* The same link as a code to scan, opening the live site: held up at a table, or on a screen. */}
      <div className="cs-opts cs-qr-row"><QrCode text={`${LIVE}${path}`} label={`QR code for ${ticket.title}`} /><small>Or let them scan this. It opens the same link.</small></div></>;
  };

  const side = opened && <>
    <div className="cs-shade" onClick={() => setOpen(null)} />
    <aside key={opened.id} className="cs-side" role="dialog" aria-modal="true" aria-label={inviting ? `Invite to ${opened.title}` : opened.title}>
      <div className="cs-side-top"><div>{inviting && <small>Invite to</small>}<h2>{opened.title}</h2></div><button className="cs-btn sm" autoFocus onClick={() => setOpen(null)}>Close</button></div>
      {/* eslint-disable-next-line @next/next/no-img-element -- one fixed picture, already sized */}
      {opened.cover && <img className="cs-side-cover" src={opened.cover} alt="" />}
      {inviting ? <><p className="cs-side-when"><b>{opened.day}, {opened.time}</b>{opened.place && ` · ${opened.place}`}</p>{invite(opened)}</> : more(opened)}</aside></>;
  const postSheet = posting && viewer && <div key="post" className="cs-sheet cs-post fresh">
    <div className="cs-sheet-top"><h3>Start something</h3><button className="cs-more" aria-expanded="true" onClick={() => setPosting(false)}>Close<Chevron /></button></div>
    <Composer campus={campus} tags={screen.places} soon={soon} onDone={() => { setDraft(''); setPosting(false); }} onReview={id => { setTyped(''); if (wide) setSel(id); show(id, 'more'); }}
      spots={screen.spots} you={you} mapPick={mapPick} onPicking={setPicking} initial={draft} onKeep={keep}
      onMap={!wide && land && screen.spots.length ? () => { setOpen(null); setView('near'); } : undefined} /></div>;
  // Where places are required, the map shows them as dots while posting; a dot pressed is picked as its pill would be.
  const placing = posting && viewer && screen.spots.length ? { spots: screen.spots, shown: picking.shown, tag: picking.tag, onPick: pickSpot } : null;
  const nothing = <div className="cs-nothing"><div className="cs-nothing-top"><Tile top="This week" big="Open" /><div><h3>{typed.trim() ? 'Nothing matches' : 'Nothing here yet'}</h3><p>{typed.trim() ? 'Try another word, or post a plan of your own.' : 'Post a plan of your own and it shows here at once.'}</p></div></div>
    <div className="cs-nothing-stub"><small>Yours could be the first this week.</small></div></div>;
  const plus = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true"><path d="M12 4.5v15M4.5 12h15" /></svg>;
  const row = (id: string, at: number) => { const ticket = byId.get(id)!; return card(ticket, at); };
  const [count, ...words] = (picked.marker ?? '').split(' ');
  // Only an event at a place Loopd knows has a spot on the map, and the line says how many do.
  const nearLine = meant(typed).length ? `${onMap.length} on the map for “${typed.trim()}”` : !shown.length ? 'Nothing on this week yet' : onMap.length === shown.length ? `${onMap.length} on the map this week` : `${onMap.length} of ${shown.length} this week are on the map`;

  const bar = <CampusBar screen={screen} groups={groups} club={club} on="week" signInHref={signInHref} door={door} signOut={signOut} swap={swap}>
    {onYou}
    {live && (live.usedAt ? <div className="cs-live used"><small>{live.giver}</small><b>{byId.get(live.listingId)?.status ?? 'Used'}</b></div>
      : <div className="cs-live"><small>Show at the counter</small><b>{live.text}</b><Clock /><button disabled={busy} aria-busy={busy && pressed === `use ${live.listingId}`} onClick={() => run(`use ${live.listingId}`, () => markRewardUsed(live.listingId))}>{say(`use ${live.listingId}`, 'Mark as used')}</button></div>)}
  </CampusBar>;
  const ask = <input type="search" placeholder="What do you feel like doing?" aria-label="Say what you feel like doing" value={typed} onChange={event => search(event.target.value)} />;
  const post = viewer ? <button className="cs-plus" aria-label="Post a plan" aria-expanded={posting} onClick={togglePost}>{plus}</button> : <Link className="cs-plus" aria-label="Post a plan" href={signInHref}>{plus}</Link>;
  const shelf = earning.length > 0 && <div className="cs-shelf"><h2>Rewards you are earning</h2><ul className="cs-coupons">{earning.map(coupon => <CouponRow key={coupon.id} coupon={coupon} showing={showing === coupon.id} busy={busy} waiting={busy && pressed === `coupon ${coupon.id}`}
    onShow={() => setShowing(now => now === coupon.id ? null : coupon.id)} onUse={() => run(`coupon ${coupon.id}`, () => markCouponUsed(coupon.id), () => setShowing(null))} />)}</ul></div>;

  // Wide: search and sources on one line across the page, then the week in a column of its own with the map beside it.
  // The words to try open under the search line, and the list is what turns the map.
  if (wide) return <div className="cs cs-wide">{bar}
    <main className="cs-main"><section className="cs-fill">
      <div className="cs-strip">
        <div className="cs-find">{ask}
          <div className="cs-try" role="group" aria-label="Words to try" onMouseDown={event => event.preventDefault()}><small>Try</small>{SAY.map(word => <button key={word} className="cs-opt" aria-pressed={typed === word}
            onClick={event => { glide(() => search(typed === word ? '' : word)); event.currentTarget.blur(); (document.activeElement as HTMLElement | null)?.blur?.(); }}>{word}</button>)}</div></div>
        {code}
        <div className="cs-srcs" ref={srcs} role="group" aria-label="Where plans are listed from">
          {([['best', 'Best for you'], ['people', 'People'], ['all', campus.listSource]] as const).map(([key, label]) => <button key={key} aria-pressed={(view === 'near' ? 'best' : view) === key} onClick={() => glide(() => { setView(key); setOpen(null); rail.current?.scrollTo?.({ top: 0 }); })}>{label}</button>)}
          {SOON.filter(name => name !== campus.listSource).map(name => <span key={name}>{name}<i>soon</i></span>)}</div>
      </div>
      {message && <p className="cs-alert" role="alert">{message}</p>}
      {postSheet && <div className="cs-wide-post">{postSheet}</div>}
      <div className="cs-split">
        <div className="cs-col">
          <div className="cs-tally">{post}<h2 aria-live="polite">{follow
            ? <b>{listBest.length + listRest.length ? `${listBest.length + listRest.length} in ${seenName}` : `Nothing in ${seenName}${typed.trim() ? ` for “${typed.trim()}”` : ' this week'}`}</b>
            : <><b>{picked.line}</b>{shown.length > 0 && <span>{onMap.length === shown.length ? 'All' : onMap.length} on the map</span>}</>}</h2></div>
          <div className="cs-scroll" ref={rail}>
            {wants && !typed.trim() && <WantAsks data={wants} />}
            <div className="cs-grid">{picked.nothing || (!listBest.length && !listRest.length) ? nothing : <>
              {listBest.map(row)}
              {listRest.length > 0 && <div className="cs-then"><b>{follow ? listRest.length : count}</b><span>{words.join(' ')}</span></div>}
              {listRest.map((id, at) => row(id, listBest.length + 1 + at))}</>}</div>
            {wants && <Wants data={wants} typed={typed} signIn={viewer ? undefined : signInHref} />}
            {shelf}
          </div>
        </div>
        <Near beside swap={swap} land={land!} tickets={onMap} me={viewer && { first: viewer.first, photo: viewer.photo, plan: viewer.plan }} asked={meant(typed).length ? typed.trim() : ''} picked={lit} onPick={pickOnMap} hot={hot} onHover={setHot} onYou={setYou} onView={onView} placing={placing} />
      </div>
    </section></main>
    {side}
  </div>;

  return <div className="cs">{bar}
    <main className="cs-main"><section className="cs-fill">
      <div className="cs-ask"><input type="search" placeholder="What do you feel like doing?" aria-label="Say what you feel like doing" value={typed} onChange={event => search(event.target.value)} />{code}</div>
      {/* The count sits in a pill, and posting starts from the "+" at its left end: above the row, so it is there wherever the row is scrolled to (design D13). The filters sit on the same line, each a pill (loop-on-you, design D4). */}
      <div className="cs-count"><div className="cs-tally">
        {post}
        <h2 aria-live="polite">{near ? nearLine : picked.line}</h2></div>
        <div className="cs-tabs">{([['best', 'Best for you'], ['people', 'People'], ['all', campus.listSource], ...(land ? [['near', 'Near you'] as const] : [])] as const).map(([key, label]) => <button key={key} aria-pressed={view === key} onClick={() => { setView(key); setOpen(null); setEntering(true); }}>{label}</button>)}</div>
        <div className="cs-says"><small>Try</small>{SAY.map(word => <button key={word} className="cs-opt" aria-pressed={typed === word} onClick={() => search(typed === word ? '' : word)}>{word}</button>)}</div></div>
      {message && <p className="cs-alert" role="alert">{message}</p>}
      {wants && !near && !typed.trim() && <WantAsks data={wants} />}
      {near ? <>{postSheet && <div className="cs-railwrap cs-near-post"><div className="cs-rail">{postSheet}</div></div>}
        <Near swap={swap} land={land} tickets={onMap} me={viewer && { first: viewer.first, photo: viewer.photo, plan: viewer.plan }} asked={meant(typed).length ? typed.trim() : ''} onYou={setYou} placing={placing && { ...placing, onDone: () => setView('best') }} picked={opened?.id ?? null} onPick={id => { setCopied(false); setPosting(false); setOpen(id ? { id, pane: 'more', fresh: true } : null); }}>
          {opened && <div className="cs-rail" ref={rail}>{card(opened, 0)}</div>}</Near></>
      : <div className={`cs-evs ${entering ? 'in' : ''}`} key={entering ? `${typed}|${view}` : 'row'}>
        {none ? postSheet ? <div className="cs-railwrap"><div className="cs-rail">{nothing}{postSheet}</div></div> : nothing
          : <div className="cs-railwrap"><div className="cs-rail" ref={rail} onScroll={measure}>
              {postSheet}
              {rowBest.map(row)}
              {rowRest.length > 0 && <div className="cs-then" style={{ '--i': rowBest.length } as React.CSSProperties}><b>{count}</b><span>{words.join(' ')}</span></div>}
              {rowRest.map((id, at) => row(id, rowBest.length + 1 + at))}</div>
            <button className="cs-rgo l" hidden={ends.left} aria-label="Earlier events" onClick={() => rail.current?.scrollBy({ left: -604, behavior: 'smooth' })}><Chevron /></button>
            <button className="cs-rgo r" hidden={ends.right} aria-label="More events" onClick={() => rail.current?.scrollBy({ left: 604, behavior: 'smooth' })}><Chevron /></button></div>}
      </div>}
      {wants && !near && <Wants data={wants} typed={typed} signIn={viewer ? undefined : signInHref} />}
      {shelf}
    </section></main>
    {side}
  </div>;
}

/**
 * The top bar of the campus pages: the app's one bar (./top-bar.tsx), led back to this campus, with the account card
 * or the way in. `on` is which of the bar's own pages this is, and `children` is what a page puts before the avatar.
 */
/** Whether a campus is open to the person: signed out (to look), the admin, or anyone with a school. Someone signed in with an email at no school has the games alone. */
export const atSchool = (viewer: Screen['viewer']) => !viewer || viewer.admin || !!viewer.schools.home || viewer.schools.added.length > 0;

export function CampusBar({ screen, groups = [], club = null, signInHref, door, signOut = null, on, swap, lean, children }: { screen: Screen; /** A shared event's page: the bar without its links (TopBar lean). */ lean?: boolean; /** The person's groups, named in the bar as on the groups pages. */ groups?: BarGroup[]; /** The person's official clubs: the bar's club pill. */ club?: BarClub | null; signInHref: string; /** With it, "Sign in" opens the sign-in card over the page in place of going to the sign-in page. */ door?: Door; signOut?: ReactNode; on?: 'week' | 'ink' | 'doodles' | 'organizers'; swap?: SwapCampus[]; children?: ReactNode }) {
  const { campus, viewer } = screen;
  // The groups pages' links are in the card for anyone who has a group, as they are on those pages.
  return <TopBar home={`/c/${campus.slug}`} on={on} club={club} member={groups.length > 0} plus={viewer?.plan === 'plus' || viewer?.admin} school={atSchool(viewer)} lean={lean} exit={!!viewer}
    account={viewer ? <Account screen={screen} signOut={signOut} swap={swap} groups={groups.length > 0} /> : door ? <SignInHere {...door} quiet={lean} /> : <Link className={`cs-btn sm${lean ? '' : ' go'}`} href={signInHref}>Sign in</Link>}>{children}</TopBar>;
}

function CouponRow({ coupon, showing, busy, waiting, onShow, onUse }: { coupon: Coupon; showing: boolean; busy: boolean; /** This row's own press is being answered. */ waiting: boolean; onShow: () => void; onUse: () => void }) {
  const ready = coupon.earned && !coupon.usedAt;
  return <li className={ready ? 'ready' : ''}><Gauge have={coupon.done} need={coupon.need} /><div><small>{coupon.giver}</small><b>{coupon.text}</b><span>{coupon.progress}</span></div>
    {ready && <button aria-expanded={showing} onClick={onShow}>{showing ? 'Close' : 'Ready'}</button>}
    {ready && showing && <div className="show"><span>Show at the counter · <Clock /></span><button disabled={busy} aria-busy={waiting} onClick={onUse}><SeatsWord on={waiting} word="Mark as used" plate>Mark as used</SeatsWord></button></div>}</li>;
}

/**
 * The avatar with its level badge, and the card under it (public/demo/mockups-account-card-trim.html, B): the level, whose
 * bar opens the three levels; three lines (picture, schools, colours); and one line of pills, the rest under "More".
 * The groups pages show the same one (app/groups/bar.tsx).
 */
export function Account({ screen, signOut, swap = [], groups = false }: { screen: Screen; signOut: ReactNode; swap?: SwapCampus[]; /** The person has a group, so the groups pages' links are in the card. */ groups?: boolean }) {
  const viewer = screen.viewer!, [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), [levels, setLevels] = useState(false), [extra, setExtra] = useState(false);
  // The pick shows at once, and goes back if it could not be kept.
  const [face, setFace] = useState(viewer.face), [picking, setPicking] = useState(false), [moved, setMoved] = useState(false), [keeping, save] = useTransition(), [schooling, setSchooling] = useState(false);
  // Their own campus, for a school with more than one, and the move to another.
  const home = swap.find(each => each.home), [moving, move] = useTransition(), [moveNote, setMoveNote] = useState<string | null>(null);
  const choose = (next: number) => { const before = face; setFace(next); setMoved(true); save(async () => { if (!(await faceAction(next)).ok) setFace(before); }); };
  // The animal they had made from a photo, how many more they may make, and whether the pane that makes one is open.
  const [own, setOwn] = useState(viewer.own), [owns, setOwns] = useState(viewer.owns), [left, setLeft] = useState(viewer.makesLeft), [asked, setAsked] = useState(viewer.asked), [making, setMaking] = useState(false);
  // "Save your picture" takes the picker's place in the card: the rows step aside for it as they do for the picker.
  const [saving, setSaving] = useState(false);
  const me: Face = { first: viewer.first, photo: face === PHOTO ? viewer.ownPhoto : face === CUSTOM ? own : animal(face), plan: viewer.plan === 'plus' ? 'plus' : asked ? 'ink' : 'free' }, level = viewer.level, top = LEVELS[LEVELS.length - 1].from, next = LEVELS[level + 1];
  // Every loader shows this face on this blot (components/loading): the last seat of the ticket, and the small one.
  useEffect(() => { rememberMe({ face: me.photo, plan: me.plan, seed: `${viewer.first}${me.photo ?? ''}` }); }, [me.photo, me.plan, viewer.first]);
  // What a new animal may be drawn from (Ink: making it yours): their own made ones still theirs alone (no tier, or made on this visit), and the Ink ones. The admin may start from any. The server checks it again (baseOf).
  // Everyone is shown them: without Ink the step offers Ink where the drawing would be (canBase).
  const canBase = me.plan !== 'free' || viewer.admin, bases = [...new Map([...owns.flatMap((src, at) => viewer.personal.includes(src) || !viewer.owns.includes(src) ? [{ src, name: `Your own animal ${at + 1}` }] : []), ...viewer.picks.premium, ...(viewer.admin ? [...viewer.picks.school, ...viewer.picks.core] : [])].map(one => [one.src, { src: one.src, name: one.name }])).values()];
  /** One of the animals they had made, which may not be the one in use. */
  const chooseOwn = (next: string) => { const before = { face, own }; setOwn(next); setFace(CUSTOM); setMoved(true); save(async () => { if (!(await ownFaceAction(next)).ok) { setOwn(before.own); setFace(before.face); } }); };
  useEffect(() => {
    if (!open) return;
    // By the path the click took, not by where its target is now: a button that swaps the card's contents is gone from the card by then.
    const away = (event: MouseEvent) => { if (box.current && !event.composedPath().includes(box.current)) setOpen(false); }, key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('click', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', key); };
  }, [open]);
  /** Another animal, never the one you have: the front door's seat, kept. */
  // Shuffle gives any animal the person may use: the premium ones too, once they subscribed.
  const shuffle = () => {
    const pool = [...viewer.picks.school, ...viewer.picks.core, ...(asked || viewer.admin ? viewer.picks.premium : [])].filter(tile => tile.face === null ? !(face === CUSTOM && own === tile.src) : tile.face !== face), next = pool[Math.floor(Math.random() * pool.length)];
    if (next) { if (next.face === null) chooseOwn(next.src); else choose(next.face); }
  };
  /** One animal of the picker. A premium one opens the plan for someone who has not subscribed. */
  // The picker is one grid. `find` narrows it by name, `only` to one kind: the school's own animals, or the Ink ones. Each kind wears its ring wherever it is.
  const [find, setFind] = useState(''), [only, setOnly] = useState<'' | 'school' | 'ink'>('');
  const hit = (words: string, kind: '' | 'school' | 'ink') => (!only || only === kind) && words.toLowerCase().includes(find.trim().toLowerCase());
  const called = (one: Pet) => `${one.name} ${one.words}`;
  const tile = (one: Pet, premium = false, locked = false, school = false) => <button key={one.src} className={`cs-pet ${premium ? 'gold' : school ? 'school' : ''}`} title={one.face === null ? undefined : NAMES[one.face]} aria-pressed={one.face === null ? face === CUSTOM && own === one.src : face === one.face} aria-label={one.name}
    onClick={() => locked ? setMaking(true) : one.face === null ? chooseOwn(one.src) : choose(one.face)}><img src={one.src} alt="" />{premium ? <InkMark /> : school && <SchoolMark />}{keeping && (one.face === null ? face === CUSTOM && own === one.src : face === one.face) && <span className="seats-over"><SeatsSmall size={20} face={one.src} /></span>}</button>;
  const avatar = (big = false) => <span className={`cs-ava ${big ? 'big' : ''}`}><FaceDot key={big ? face : 0} face={me} className={big && moved ? 'new' : ''} /><b className="cs-lvb">{level + 1}</b>{viewer.admin && <i className="cs-crown" title="Admin"><svg viewBox="0 0 24 20" aria-hidden="true"><path d="M3 16.5 1.5 5.5l5.6 4.2L12 2l4.9 7.7 5.6-4.2L21 16.5z" /><circle cx="1.8" cy="4.6" r="1.6" /><circle cx="12" cy="2" r="1.7" /><circle cx="22.2" cy="4.6" r="1.6" /></svg></i>}</span>;
  return <div className="cs-acct" ref={box}>
    <button aria-expanded={open} aria-label={`${viewer.name}, ${LEVELS[level].name}. Show your level`} onClick={() => { setPicking(false); setSchooling(false); setMoved(false); setLevels(false); setExtra(false); setOpen(!open); }}>{avatar()}</button>
    {open && <div className="cs-lvl" role="dialog" aria-label="Your level">
      <div className="cs-lvl-top"><button className="cs-ava-pick" aria-expanded={picking} aria-label="Change your picture" onClick={() => { setPicking(saving || !picking); setMaking(false); setSchooling(false); setSaving(false); }}>{avatar(true)}<i><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.5 2.8l2.7 2.7L5.6 13.1 2.5 13.5l.4-3.1z" /></svg></i></button><div><strong>{viewer.name}</strong><span>{LEVELS[level].name} · {next ? `${next.from - viewer.outings} more to ${next.name}` : 'Top level'}</span></div>
        {/* The bar is the button that opens the three levels, and what an outing is. */}
        <button className="cs-lvbar" aria-expanded={levels} aria-label={`${viewer.outings} of ${top} outings. What the levels give`} onClick={() => setLevels(!levels)} style={{ '--to': Math.min(1, viewer.outings / top) } as React.CSSProperties}><i />{LEVELS.slice(1).map(each => <em key={each.name} style={{ left: `${each.from / top * 100}%` }} className={viewer.outings >= each.from ? 'hit' : ''} />)}</button>
        {levels && <div className="cs-lvls"><ul>{LEVELS.map((each, at) => <li key={each.name} className={at === level ? 'now' : ''}><b>{each.name}</b><small>{at === level ? 'You' : at < level ? 'Passed' : `${each.from - viewer.outings} to go`}</small><span>{each.gets}</span></li>)}</ul>
          <p>An outing is any time you check in with at least one other person.</p></div>}</div>
      {/* eslint-disable @next/next/no-img-element -- icons from public/animals, and the sign-in account's photo at its own address */}
      {picking && saving ? <SaveFace face={me.photo ?? ''} onBack={() => { setSaving(false); setPicking(false); }} />
      : picking && making ? <OwnFace asked={asked} left={left} bases={bases} plus={me.plan === 'plus' || viewer.admin} ink={canBase} wearing={me.photo} current={owns.includes(own ?? '') ? own ?? '' : owns[owns.length - 1] ?? ''} onAsked={() => setAsked(true)} onBack={() => setMaking(false)} onKept={(kept, dropped) => { setOwn(kept); setOwns(had => [...had.filter(one => one !== kept && one !== dropped), kept]); }} onMade={(made, more) => { setOwn(made); setOwns(had => [...had, made]); setLeft(more); setAsked(true); setFace(CUSTOM); setMoved(true); }} />
      : picking ? <div className="cs-lvl-body cs-pets">
        {/* Search on its own line, the two filters under it with how many each shows; Shuffle and Done in the foot (public/demo/mockups-picture-card-height.html, C) */}
        <div className="cs-pets-top"><input type="search" value={find} onChange={event => setFind(event.target.value)} aria-label="Search animals" placeholder="Search animals" />
          {viewer.picks.school.length > 0 && <button className="cs-btn sm school" aria-label="Mascots" title="Mascots" aria-pressed={only === 'school'} onClick={() => setOnly(only === 'school' ? '' : 'school')}><SchoolMark /><small aria-hidden="true">{viewer.picks.school.length}</small></button>}
          <button className="cs-btn sm gold" aria-label="Ink" title="Ink" aria-pressed={only === 'ink'} onClick={() => setOnly(only === 'ink' ? '' : 'ink')}><InkMark /><small aria-hidden="true">{viewer.picks.premium.length + owns.filter(one => ![...viewer.picks.core, ...viewer.picks.premium].some(each => each.src === one)).length}</small></button></div>
        <PicturesWait className="cs-pets-grid" label="Pick your picture">
          {/* Making one is always first. Then the person's own, their school's, the premium ones, and the rest. */}
          <button className="cs-pet add gold" aria-label="Create your own" aria-describedby={me.plan !== 'free' || viewer.admin ? 'cs-own-left' : undefined} onClick={() => setMaking(true)}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>{me.plan === 'plus' || viewer.admin ? <span id="cs-own-left" className="cs-own-left plus" title="No limit"><InkMark plus /><span className="cs-sr">no limit</span></span> : me.plan === 'ink' && <span id="cs-own-left" className={`cs-own-left ${left ? '' : 'none'}`} title={`${left} left`}>{left}<span className="cs-sr"> left</span></span>}</button>
          {viewer.ownPhoto && hit('your photo', '') && <button className="cs-pet photo" aria-pressed={face === PHOTO} aria-label="Your photo" onClick={() => choose(PHOTO)}><img src={viewer.ownPhoto} alt="" /></button>}
          {hit('your own animal made', 'ink') && owns.filter(one => ![...viewer.picks.core, ...viewer.picks.premium].some(each => each.src === one)).map((one, at) => <button key={one} className="cs-pet gold" aria-pressed={face === CUSTOM && own === one} aria-label={`Your own animal${owns.length > 1 ? ` ${at + 1}` : ''}`} onClick={() => chooseOwn(one)}><img src={one} alt="" /></button>)}
          {viewer.picks.school.filter(one => hit(called(one), 'school')).map(one => tile(one, false, false, true))}
          {viewer.picks.premium.filter(one => hit(called(one), 'ink')).map(one => tile(one, true, !asked && !viewer.admin))}
          {viewer.picks.core.filter(one => hit(called(one), '')).map(one => tile(one))}</PicturesWait>
        <div className="cs-pets-foot"><small>Animal icons by <a href="https://www.figma.com/community/file/1514963172455082116" target="_blank" rel="noreferrer">Tran Mau Tri Tam</a>, CC BY 4.0.</small>
          <button className="cs-btn sm" onClick={shuffle}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 4.5h2.6c1.3 0 2.4.7 3 1.8l1.8 3.4c.6 1.1 1.7 1.8 3 1.8h2.6M12.5 9.5l2 2-2 2M1.5 11.5h2.6c.8 0 1.6-.3 2.1-.8M9.8 5.3c.5-.5 1.3-.8 2.1-.8h2.6M12.5 2.5l2 2-2 2" /></svg>Shuffle</button>
          <button className="cs-btn sm go" onClick={() => setPicking(false)}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" /></svg>Done</button></div></div>
      /* eslint-enable @next/next/no-img-element */
      : schooling ? <div className="cs-lvl-body cs-sch-pane"><AddSchools schools={viewer.schools} onDone={() => setSchooling(false)} />
        <p>Add your LinkedIn profile and tick the schools you have been at. Their animals join your picker. A school that is not here yet is coming soon.</p>
        <div className="cs-sch-open">{viewer.schools.added.flatMap(slug => viewer.schools.all.filter(each => each.slug === slug)).map(each => <a key={each.slug} className="cs-btn sm" href={`/c/${each.slug}`}>Open {each.name}</a>)}<button className="cs-btn sm" onClick={() => setSchooling(false)}>Back</button></div></div>
      : <><div className="cs-lvl-lines">
        <div className="cs-lvl-line"><b>Picture</b><span>{face === PHOTO ? 'Your photo' : face === CUSTOM ? 'Your own animal' : `Your ${NAMES[face] ?? 'animal'}`}</span><button className="cs-btn sm" onClick={() => { setPicking(true); setSaving(true); setSchooling(false); }}>Save it</button></div>
        {/* Which campus of the school is the person's own, for a school with more than one. The other is one press away. */}
        {home && swap.filter(each => !each.home).map(each => <div className="cs-lvl-line" key={each.slug}><b>Campus</b><span>{moveNote ?? home.title}</span>
          <button className="cs-btn sm" disabled={moving} onClick={() => move(async () => { const done = await changeCampusAction(each.slug); if (done.ok) window.location.assign(`/c/${each.slug}`); else setMoveNote(done.message); })}><SeatsWord on={moving} word={`Change to ${each.title}`}>{`Change to ${each.title}`}</SeatsWord></button></div>)}
        {/* The schools the person has. Adding their LinkedIn profile unlocks the others they have been at: their animals, and their campuses. */}
        <div className="cs-lvl-line"><b>Schools</b><span>{[viewer.schools.home, ...viewer.schools.added].flatMap(slug => viewer.schools.all.find(each => each.slug === slug)?.name ?? []).join(', ') || 'None yet'}</span>
          <button className="cs-btn sm" aria-label="Add a school" onClick={() => setSchooling(true)}>+ Add</button></div>
        <Kits className="cs-lvl-line" yours={['loop', ...(viewer.schools.home ? [viewer.schools.home] : []), ...viewer.schools.added]} any={viewer.anyKit} /></div>
        {/* One line of pills: the plan, the groups pages, everything else under More, the way out. */}
        <div className="cs-lvl-foot">
          {me.plan === 'plus' ? <a className="cs-btn sm" href={INK_PAGE} aria-label="You have Ink+"><InkMark plus />Ink+</a> : <GetInk plan={me.plan === 'ink' ? 'plus' : 'ink'} place={me.plan === 'ink' ? 'account: Get Ink+' : 'account: Get Ink'} small />}
          {groups && <nav className="cs-lvl-links" aria-label="Groups"><GroupLinks all={false} /></nav>}
          {/* More and the way out stay together at the end, so on a phone they wrap as one and the menu opens over the card. */}
          <span className="cs-lvl-end"><span className="cs-lvl-extra"><button className="cs-btn sm" aria-expanded={extra} onClick={() => setExtra(!extra)}>More<Chevron /></button>
            {extra && <span className="cs-lvl-pop">
              <Link href="/c/find">Find my groups</Link>
              <Link href="/c/soon">Coming soon</Link>
              <a href={IMPRINT_PAGE}>Claim your club</a>
              <Link href="/ext/connect">Browser extension</Link>
              {groups && !viewer.admin && <Link href="/groups/archive">How we got here</Link>}
              {viewer.admin && <nav aria-label="Admin"><h4>Admin</h4><Link href="/c/admin">Run the campus</Link><Link href="/groups">The groups site</Link><Link href="/groups/archive">How we got here</Link></nav>}</span>}</span>
          {signOut && <span className="cs-lvl-out">{signOut}</span>}</span></div></>}</div>}
  </div>;
}
