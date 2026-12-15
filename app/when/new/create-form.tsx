'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, type ReactNode } from 'react';
import { addDays, dayNum, dow, mon, windowDays } from '@/lib/days';
import { DURATIONS, MAX_DAYS, hourText, isWeekend, lengthText, stepOf } from '@/lib/when/slots';
import { createPollAction, updatePollAction } from '../actions';
import { Panel } from '../parts';
import { usePressWait } from '@/components/loading/press-wait';

const KEPT = 'wn-new', WEEKS = 5, STEP = 21;
type Plan = { title: string; startDate: string; endDate: string; hourStart: string; hourEnd: string; expectedSize: string; /** The last day to answer. */ by: string; threshold: string; /** '1' when Saturdays and Sundays are in the poll. */ weekends: string; /** Where it is; empty when the poll does not say. */ place?: string; /** How many minutes the meeting runs. */ duration: string };
const HOURS = Array.from({ length: 25 }, (_, hour) => hour);
const monday = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
const short = (day: string) => `${dayNum(day)} ${mon(day)}`, full = (day: string) => `${dow(day)} ${short(day)}`;
const later = (a: string, b: string) => a > b ? a : b;
const LEFT = 'M10 3 5 8l5 5', RIGHT = 'M6 3l5 5-5 5';
const Arrow = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/**
 * The plan for a new poll (public/demo/mockups-when-days.html). The days and the last day to answer are picked on one
 * calendar: a pill says which of the two a tap sets, and says what to tap. The Sat Sun header leaves weekends out or in (direction A). What is typed is kept in this tab, so signing in on the way does not
 * lose it. The times are on the clock of whoever makes the poll: their browser says which.
 *
 * With `edit` it changes that poll in place of making one: the same fields, filled in, and nothing kept in the tab.
 *
 * On a laptop (.wn-make in when.css) it is one screen: the ticket across the top, the plan and the days side by side at
 * one height, and the action on a line across the foot.
 */
export function CreateForm({ signIn, first, today, head, edit, group, groups = [], places = [] }: { /** The groups the person may start a poll for, for "Who is it for"; none shown with none. */ groups?: { ref: string; name: string }[]; /** Names to offer as the place is typed: the person's own, then their campus's (lib/when/places.ts). */ places?: string[]; /** The group the poll is for, when it was started from one. */ group?: { ref: string; name: string; size: number; href: string }; /** Where a signed-out person signs in; null when signed in. */ signIn: string | null; first: Plan; today: string; /** What leads the first column. */ head: ReactNode; /** The poll being changed. */ edit?: string }) {
  const [plan, setPlan] = useState(first), [state, submit, pending] = useActionState(edit ? updatePollAction : createPollAction, null);
  usePressWait(pending);
  const [mode, setMode] = useState<'days' | 'by'>('days'), [half, setHalf] = useState(false), [far, setFar] = useState(false), [from, setFrom] = useState(() => monday(today));
  // After the first paint, so the page the server drew and the one the browser draws start the same.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the tab's own storage
  useEffect(() => { if (edit) return; try { const kept = sessionStorage.getItem(KEPT); if (kept) setPlan(now => { const { title, startDate, endDate, hourStart, hourEnd, weekends } = { ...now, ...JSON.parse(kept) as Partial<Plan> }; return { ...now, title, startDate, endDate, hourStart, hourEnd, weekends, by: later(today, addDays(startDate, -1)) }; }); } catch {} }, [edit, group, today]);
  const change = (patch: Partial<Plan>) => {
    const next = { ...plan, ...patch };
    setPlan(next);
    if (!edit) try { sessionStorage.setItem(KEPT, JSON.stringify(next)); } catch {}
  };
  const set = (key: keyof Plan) => (event: { target: { value: string } }) => change({ [key]: event.target.value });
  // A year ahead at most. The last day to answer is any day up to the poll's last day.
  const closed = (day: string) => day < today || day > addDays(today, 365) || (mode === 'by' ? day > plan.endDate : plan.weekends === '0' && isWeekend(day));
  const tap = (day: string) => {
    if (closed(day)) return;
    if (mode === 'by') { setMode('days'); return change({ by: day }); }
    // The first tap starts the run of days; the second fills every day between the two, whichever was tapped first,
    // up to three months. A second tap further off than that changes nothing and says so. A tap after the run starts over.
    const one = plan.startDate, long = half && windowDays(day < one ? day : one, later(day, one)).length > MAX_DAYS, ends = half && !long;
    setFar(long);
    if (long) return;
    const startDate = ends && one < day ? one : day, endDate = ends ? later(day, one) : day;
    setHalf(!ends);
    change({ startDate, endDate, by: edit && plan.by <= endDate ? plan.by : later(today, addDays(startDate, -1)) });
  };
  const send = (data: FormData) => {
    // The poll closes when the last day to answer ends, on this browser's clock.
    const by = new Date(`${plan.by}T23:59:59`);
    data.set('deadline', Number.isNaN(by.getTime()) ? '' : by.toISOString());
    data.set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (!edit) try { sessionStorage.removeItem(KEPT); } catch {}
    submit(data);
  };
  const days = windowDays(from, addDays(from, WEEKS * 7 - 1));
  // Said on the form, before the press, in words that name the field.
  const problem = Number(plan.hourEnd) <= Number(plan.hourStart) ? '"To this hour" has to be later than "From this hour".' : null;
  const range = plan.startDate === plan.endDate ? full(plan.startDate) : `${mon(plan.startDate) === mon(plan.endDate) ? dayNum(plan.startDate) : short(plan.startDate)} to ${short(plan.endDate)}`;
  const look = (day: string) => edit && day === plan.by ? ' by' : day === plan.startDate || day === plan.endDate ? ' end' : day > plan.startDate && day < plan.endDate ? ' in' : '';
  return <form action={send}>
    <input type="hidden" name="startDate" value={plan.startDate} /><input type="hidden" name="endDate" value={plan.endDate} /><input type="hidden" name="weekends" value={plan.weekends} />{edit && <input type="hidden" name="pollId" value={edit} />}{group && <input type="hidden" name="group" value={group.ref} />}
    {head}<Panel tab="Your plan"><div className="wn-fields">
      <label className={edit ? 'wn-f' : 'wn-f wide'}><span>What are you planning</span><input name="title" required maxLength={80} placeholder="Problem set night" value={plan.title} onChange={set('title')} /></label>
      {edit && <label className="wn-f"><span>Where, if you know</span><input name="place" maxLength={120} placeholder="City Hops" autoComplete="off" list={places.length ? 'wn-places' : undefined} value={plan.place ?? ''} onChange={set('place')} />
        {places.length > 0 && <datalist id="wn-places">{places.map(name => <option key={name} value={name} />)}</datalist>}</label>}
      <label className="wn-f"><span>From this hour</span><select name="hourStart" value={plan.hourStart} onChange={set('hourStart')}>{HOURS.slice(0, 24).map(hour => <option key={hour} value={hour}>{hourText(hour)}</option>)}</select></label>
      <label className="wn-f"><span>To this hour</span><select name="hourEnd" value={plan.hourEnd} onChange={set('hourEnd')}>{HOURS.slice(1).map(hour => <option key={hour} value={hour}>{hour === 24 ? 'Midnight' : hourText(hour)}</option>)}</select></label>
      {/* One box, as the hours are: picking a group opens the form for it, and what is typed is kept in the tab. */}
      {!edit && groups.length > 0 && <label className="wn-f wide"><span>Who is it for</span><select value={group?.ref ?? ''} onChange={event => window.location.assign(event.target.value ? `/when/new?group=${encodeURIComponent(event.target.value)}` : '/when/new')}>
        <option value="">Just me and my friends</option>{groups.map(each => <option key={each.ref} value={each.ref}>{each.name}</option>)}
      </select></label>}
      {!edit && <><input type="hidden" name="expectedSize" value={first.expectedSize} /><input type="hidden" name="threshold" value={plan.threshold} /><input type="hidden" name="duration" value={plan.duration} /></>}
      {edit && <><div className="wn-f wide" role="radiogroup" aria-label="Runs for"><span>Runs for</span><div className="wn-three" style={{ '--n': DURATIONS.length } as React.CSSProperties}>
        {DURATIONS.map(each => <label key={each}><input type="radio" name="duration" value={each} checked={plan.duration === String(each)} onChange={set('duration')} />{lengthText(each)}</label>)}
      </div></div>
      <label className="wn-f wide"><span>How many people</span><input name="expectedSize" type="number" inputMode="numeric" required min={2} max={200} value={plan.expectedSize} onChange={set('expectedSize')} /></label>
      <div className="wn-f wide" role="radiogroup" aria-label="It's on when this many can make it"><span>It&apos;s on when this many can make it</span><div className="wn-three">
        {[['majority', 'Majority'], ['two_thirds', 'Two thirds'], ['everyone', 'Everyone']].map(([value, label]) => <label key={value}><input type="radio" name="threshold" value={value} checked={plan.threshold === value} onChange={set('threshold')} />{label}</label>)}
      </div></div></>}
    </div></Panel>
    <Panel tab="The days"><div className="wn-fields">
      <div className="wn-line">
        <div className="wn-modes" style={{ '--n': edit ? 2 : 1 } as React.CSSProperties}>
          <button type="button" aria-label={`The days: ${range}`} aria-pressed={mode === 'days'} onClick={() => { setMode('days'); setHalf(false); }}><small role={mode === 'days' ? 'status' : undefined}>{mode !== 'days' ? 'The days' : far ? 'Three months at most' : half ? 'Now tap the last day' : 'Tap first day, then last'}</small><b>{range}</b></button>
          {edit && <button type="button" className="by" aria-label={`Answer by ${full(plan.by)}`} aria-pressed={mode === 'by'} onClick={() => { setMode('by'); setHalf(false); }}><small role={mode === 'by' ? 'status' : undefined}>{mode === 'by' ? 'Tap the last day to answer' : 'Answer by'}</small><b>{full(plan.by)}</b></button>}
        </div>
        <button type="button" className="wn-cal-nav" aria-label="Earlier" disabled={from <= monday(today)} onClick={() => setFrom(later(monday(today), addDays(from, -STEP)))}><Arrow d={LEFT} /></button>
        <button type="button" className="wn-cal-nav" aria-label="Later" disabled={addDays(from, STEP) > addDays(today, 365)} onClick={() => setFrom(addDays(from, STEP))}><Arrow d={RIGHT} /></button>
      </div>
      <div className="wn-cal">
        <div className="wn-cal-wk tap">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(name => <span key={name} aria-hidden="true">{name}</span>)}
          <button type="button" className="wn-cal-we" aria-label={`Weekends: ${plan.weekends === '1' ? 'in the poll' : 'left out'}`} aria-pressed={plan.weekends === '1'} onClick={() => change({ weekends: plan.weekends === '1' ? '0' : '1' })}>Sat Sun<i>{plan.weekends === '1' ? 'in' : 'out'}</i></button></div>
        <div className="wn-cal-days">{days.map((day, at) => <button key={day} type="button" className={`wn-cal-d${look(day)}`} disabled={closed(day)} aria-label={full(day)} aria-pressed={look(day) !== ''} onClick={() => tap(day)}>
          {(at === 0 || dayNum(day) === 1) && <small>{mon(day)}</small>}{dayNum(day)}</button>)}</div>
      </div>
    </div></Panel>
    <div className="wn-foot">{(problem ?? state?.error) && <p className="wn-note bad" role="alert">{problem ?? state?.error}</p>}
    {signIn ? <a className="cs-btn go wn-big" href={signIn}>Sign in to create the link</a> : <button className="cs-btn go wn-big" type="submit" disabled={pending || !!problem}>{edit ? 'Save the changes' : 'Create the link'}</button>}
    <p className="wn-note">{edit ? stepOf(Number(plan.duration)) > stepOf(Number(first.duration)) ? 'Longer means bigger squares: a time someone painted is kept only where they painted all of it.' : 'The link stays the same. Times people painted outside the new days or hours are dropped.' : 'Anyone with the link can add their times. No account needed.'}</p>
    {!signIn && <div className="wn-acts wn-mid">{edit && <a className="cs-btn sm" href={`/when/${edit}`}>Back to the poll</a>}{group && <Link className="cs-btn sm" href={group.href}>Back to {group.name}</Link>}<Link className="cs-btn sm" href="/when">Your polls</Link></div>}</div>
  </form>;
}
