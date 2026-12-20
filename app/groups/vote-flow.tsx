'use client';

import Link from 'next/link';
import { useActionState, useRef, useState, type KeyboardEvent } from 'react';
import { ToolIcon } from '@/components/tools/tool-icon';
import { SeatsWord } from '@/components/loading/seats';
import { startJob } from '@/app/groups/hub-actions';
import type { PortalResult } from '@/components/emba/portal-types';

export type VoterShown = { personId: string; name: string; face: string };
const initial: PortalResult = { status: 'idle', message: '' };
const STEPS = ['Question', 'Options', 'Who votes', 'Closes', 'Results'] as const;
const OWN = 4;

const pad = (n: number) => String(n).padStart(2, '0');
const at5 = (day: Date) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T17:00`;
const plus = (day: Date, days: number) => { const next = new Date(day); next.setDate(day.getDate() + days); return next; };
/** The closing times offered as presses: tomorrow, the coming Friday after tomorrow, a week from today; all at 5pm, each once. */
export function closings(now: Date): { label: string; value: string }[] {
  const toFriday = ((5 - now.getDay() + 7) % 7) || 7;
  const choices = [{ label: 'Tomorrow 5pm', value: at5(plus(now, 1)) }, ...(toFriday > 1 ? [{ label: 'Fri 5pm', value: at5(plus(now, toFriday)) }] : []), { label: 'In a week', value: at5(plus(now, 7)) }];
  return choices.filter((choice, index) => choices.findIndex(other => other.value === choice.value) === index);
}
const shownTime = (value: string) => new Date(value).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Get a vote (openspec tool-gladys, tool-vote; public/demo/mockups-tool-gladys-hub.html): one question a screen, as the
 * guided flow, then the finished vote with one send pill. Every answer stays in the one form, so going back loses nothing.
 * It posts what lib/tools/jobs.ts's vote entry builds into one chasing ask.
 */
export function VoteFlow({ voters, scope, back, now }: { voters: readonly VoterShown[]; scope: { orgId: string; loopId: string }; back: string; now?: Date }) {
  const [state, submit, pending] = useActionState(startJob, initial);
  const [at, setAt] = useState(0), [question, setQuestion] = useState('');
  const [own, setOwn] = useState(false), [options, setOptions] = useState<string[]>(Array(OWN).fill('')), [many, setMany] = useState(false);
  const [everyone, setEveryone] = useState(true), [chosen, setChosen] = useState<readonly string[]>([]);
  const [closes, setCloses] = useState(''), [picking, setPicking] = useState(false), [chase, setChase] = useState(true), [reveal, setReveal] = useState<'counts' | 'named'>('counts');
  const [presets] = useState(() => closings(now ?? new Date()));
  const field = useRef<HTMLInputElement>(null);
  const filled = options.map(option => option.trim()).filter(Boolean), picked = voters.filter(voter => chosen.includes(voter.personId));
  const count = everyone ? voters.length : picked.length, done = at === STEPS.length;
  const ready = done || [question.trim().length > 0, !own || filled.length >= 2, everyone || picked.length > 0, closes !== '', true][at];
  const next = () => { if (ready && !done) { setAt(at + 1); requestAnimationFrame(() => field.current?.focus()); } };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Enter' && !done && (event.target as HTMLElement).tagName === 'INPUT') { event.preventDefault(); next(); } };
  const shownOptions = own ? filled : ['Yes', 'No'];
  const who = everyone ? `Everyone, ${voters.length} members` : `${picked.length} chosen: ${picked.slice(0, 5).map(voter => voter.name).join(', ')}${picked.length > 5 ? '…' : ''}`;
  const pill = (on: boolean, label: string, press: () => void, extra?: string) =>
    <button type="button" className="vt-opt" aria-pressed={on} onClick={press}>{label}{extra !== undefined && <small>{extra}</small>}</button>;
  const toggle = (id: string) => setChosen(all => all.includes(id) ? all.filter(each => each !== id) : [...all, id]);

  const bodies = [
    <><h2><label htmlFor="vt-q">What are you voting on?</label></h2>
      <input ref={field} id="vt-q" className="hub-field" autoFocus maxLength={200} placeholder="One question" value={question} onChange={event => setQuestion(event.target.value)} />
      <p className="hub-hint">Members see exactly this, with the options under it.</p></>,
    <><h2>What can they pick?</h2>
      <div className="vt-opts">{pill(!own, 'Yes or no', () => setOwn(false))}{pill(own, 'Your own options', () => setOwn(true))}</div>
      <div className="vt-slot">{own ? <>
        <div className="vt-own">{options.map((option, index) => <input key={index} className="hub-field vt-sm" aria-label={`Option ${index + 1}`} placeholder={`Option ${index + 1}`} maxLength={80} value={option}
          onChange={event => setOptions(all => all.map((each, place) => place === index ? event.target.value : each))} />)}</div>
        <div className="vt-opts">{pill(!many, 'One choice each', () => setMany(false))}{pill(many, 'Several allowed', () => setMany(true))}</div></>
        : <div className="vt-opts"><span className="vt-said">Yes</span><span className="vt-said">No</span></div>}</div></>,
    <><h2>Who votes?</h2>
      <div className="vt-opts">{pill(everyone, 'Everyone', () => setEveryone(true), String(voters.length))}{pill(!everyone, 'Chosen members', () => setEveryone(false), String(picked.length))}</div>
      <div className="vt-ppl" data-off={everyone || undefined}>{voters.map(voter =>
        <button key={voter.personId} type="button" aria-pressed={everyone || chosen.includes(voter.personId)} disabled={everyone} onClick={() => toggle(voter.personId)}>
          <img src={voter.face} alt="" width={30} height={30} />{voter.name}</button>)}</div></>,
    <><h2>When does it close?</h2>
      <div className="vt-opts">{presets.map(choice => pill(!picking && closes === choice.value, choice.label, () => { setPicking(false); setCloses(choice.value); }))}
        {pill(picking, 'Pick a time', () => { setPicking(true); setCloses(''); })}</div>
      <div className="vt-slot vt-low">{picking && <input className="hub-field vt-sm" type="datetime-local" aria-label="Closing time" value={closes} onChange={event => setCloses(event.target.value)} />}</div>
      <div className="vt-note"><span>{chase ? <><b>Loopd reminds whoever has not voted:</b> when it opens, halfway, and 24 hours before it closes. Never twice in a day, and nobody is named.</> : <><b>No reminders from Loopd.</b> You chase this one yourself.</>}</span>
        <button type="button" className="hub-mini" data-on={chase || undefined} onClick={() => setChase(!chase)}>{chase ? 'Chasing on' : 'Chasing off'}</button></div></>,
    <><h2>What do results show?</h2>
      <div className="vt-rev">
        <button type="button" aria-pressed={reveal === 'counts'} onClick={() => setReveal('counts')}><b>Counts only</b><small>Nobody sees who picked what, you included.</small></button>
        <button type="button" aria-pressed={reveal === 'named'} onClick={() => setReveal('named')}><b>With names</b><small>Everyone who votes sees who picked what.</small></button></div></>,
  ];
  const summary: [string, string][] = [['Question', question.trim()], ['Options', shownOptions.join(' · ') + (own && many ? ' (several)' : '')], ['Who votes', who],
    ['Closes', closes ? shownTime(closes) : ''], ['Results', reveal === 'counts' ? 'Counts only' : 'With names']];

  return <form action={submit} className="hub-flow vt" aria-label="Get a vote" onKeyDown={onKey}>
    <input type="hidden" name="job" value="vote" /><input type="hidden" name="orgId" value={scope.orgId} /><input type="hidden" name="loopId" value={scope.loopId} /><input type="hidden" name="back" value={back} />
    <input type="hidden" name="a-question" value={question.trim()} /><input type="hidden" name="a-options" value={own ? filled.join('\n') : ''} /><input type="hidden" name="a-many" value={own && many ? '1' : ''} />
    <input type="hidden" name="a-voters" value={everyone ? '' : picked.map(voter => voter.personId).join(',')} /><input type="hidden" name="a-closes" value={closes} />
    <input type="hidden" name="a-reveal" value={reveal} /><input type="hidden" name="a-chase" value={chase ? '1' : ''} />
    <div className="hub-fhead"><ToolIcon tool="vote" size="small" /><b>Get a vote</b>
      <span className="hub-steps" aria-label={`Step ${at + 1} of ${STEPS.length + 1}`}>{[...STEPS, null].map((_, index) => <i key={index} data-on={index <= at || undefined} />)}</span>
      <Link className="hub-x" href={`${back}/home`} aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></Link></div>
    {done ? <div className="hub-fbody"><h2>Here is your vote.</h2><p className="hub-hint">Members are reached the way each of them chose. You will see it first in Open now.</p>
        <dl className="hub-sum" role="list" aria-label="Your vote">{summary.map(([label, value]) => <div key={label} role="listitem"><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="vt-note"><span>{chase ? <><b>Loopd chases for you.</b> Three reminders at most, one a day at most, to whoever has not voted. Nobody is named.</> : <><b>Chasing is off.</b> You can still copy a reminder into WhatsApp.</>}</span></div>
        {state.message && <p className="hub-err" role="alert">{state.message}</p>}</div>
      : <div className="hub-fbody">{bodies[at]}</div>}
    <div className="hub-acts">{at === 0 ? <Link className="hub-mini" href={`${back}/home`}>Back</Link> : <button type="button" className="hub-mini" onClick={() => setAt(at - 1)}>Back</button>}
      {done ? <button className="hub-start" type="submit" disabled={pending}><SeatsWord on={pending} word="Sending">{`Send the vote to ${count}`}</SeatsWord></button>
        : <button className="hub-start" type="button" onClick={next} disabled={!ready}>Next<kbd>Enter</kbd></button>}</div>
  </form>;
}
