'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { Conditions } from '@/lib/asks/settle';
import './answer.css';

// The answer, one question a screen (openspec tool-members, spec ask-conditions; public/demo/mockups-tool-members.html
// screens 1 to 4): "Are you coming?", then "Does it depend on anything?", then what Loopd read it as, then where you
// stand. The card keeps one height whatever the step, so nothing pushes the page open. The same first screen answers an
// invitation (app/if/[token]), with yes and no only and no conditions step.

export type Choice = { label: string; tone: 'yes' | 'maybe' | 'no'; run?: () => Promise<unknown> };
export type ConditionStep = {
  /** What the box starts with: the member's last line on this ask, else their saved conditions. */
  prefill: string;
  /** The prefill came from conditions the member keeps for every headcount. */
  fromSaved: boolean;
  /** The conditions confirmed now, and the names of members they name (the member's own screen only). */
  current: Conditions; named: Record<string, string>;
  read: (text: string) => Promise<{ conditions: Conditions; named: Record<string, string> } | { error: string }>;
  confirm: (conditions: Conditions) => Promise<{ ok: true } | { error: string }>;
};
export type Standing = { counted: boolean; line: string; count: number };
type Props = {
  /** The line above the question: the event, when, and where. */
  about: string; sub?: string;
  title?: string;
  /** Under the choices: how many are in, and when a maybe lapses. */
  hint: string;
  choices: Choice[];
  answer: 'yes' | 'maybe' | 'no' | null;
  conditions?: ConditionStep;
  standing?: Standing | null;
  /** The pill back to where the member came from, on the last screen. */
  back?: { label: string; href: string };
};
type Step = 'coming' | 'depends' | 'read' | 'done';

const Lock = () => <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="2" fill="currentColor" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;

/** One condition as a chip: what it says, and the presses that change it. */
function Chip({ label, onLess, onMore, onDrop }: { label: string; onLess?: () => void; onMore?: () => void; onDrop: () => void }) {
  return <div className="ans-cond">
    <span>{label}</span>
    {onLess && <span className="ans-step"><button type="button" aria-label="Fewer" onClick={onLess}>−</button><button type="button" aria-label="More" onClick={onMore}>+</button></span>}
    <button type="button" className="ans-x" aria-label={`Take away: ${label}`} onClick={onDrop}>×</button>
  </div>;
}

export function AnswerSteps({ about, sub, title = 'Are you coming?', hint, choices, answer, conditions, standing, back }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(answer ? 'done' : 'coming');
  const [text, setText] = useState(conditions?.prefill ?? '');
  const [typed, setTyped] = useState('');
  const [held, setHeld] = useState<Conditions>(conditions?.current ?? {});
  const [named, setNamed] = useState<Record<string, string>>(conditions?.named ?? {});
  const [problem, setProblem] = useState('');
  const [busy, start] = useTransition();

  const go = (work: () => Promise<unknown>, after?: Step) => start(async () => {
    setProblem('');
    const result = await work();
    if (result && typeof result === 'object' && 'error' in result) { setProblem(String((result as { error: string }).error)); return; }
    if (after) setStep(after);
    router.refresh();
  });
  const press = (choice: Choice) => {
    if (choice.tone === 'yes' && conditions) { setStep('depends'); return; }
    if (choice.run) go(choice.run, 'done');
  };
  const next = () => {
    if (!conditions) return;
    if (!text.trim()) { go(() => conditions.confirm({}), 'done'); return; }
    start(async () => {
      setProblem('');
      const read = await conditions.read(text);
      if ('error' in read) { setProblem(read.error); return; }
      setTyped(text.trim()); setHeld(read.conditions); setNamed(read.named); setStep('read');
    });
  };
  const set = (change: Partial<Conditions>) => setHeld(now => {
    const out = { ...now, ...change };
    for (const key of Object.keys(out) as (keyof Conditions)[]) if (out[key] === undefined) delete out[key];
    return out;
  });

  const top = <div className="ans-top"><div className="ans-ev"><b>{about}</b>{sub && <span>{sub}</span>}</div></div>;
  const foot = (left: ReactNode, right: ReactNode) => <div className="ans-foot">{left}<span className="ans-sp" />{right}</div>;
  const said = problem ? <p className="ans-problem" role="alert">{problem}</p> : null;

  if (step === 'coming') return <section className="ans" aria-busy={busy}>
    {top}
    <div className="ans-q">
      <h2>{title}</h2>
      <div className={`ans-choices ans-n${choices.length}`}>
        {choices.map(choice => <button key={choice.tone} type="button" className={`ans-pill ans-${choice.tone}`} disabled={busy} onClick={() => press(choice)}>{choice.label}</button>)}
      </div>
      <p className="ans-hint">{hint}</p>
      {said}
    </div>
    <span />
  </section>;

  if (step === 'depends' && conditions) return <section className="ans" aria-busy={busy}>
    {top}
    <div className="ans-q">
      <h2>Does it depend on anything?</h2>
      <label className="ans-type"><span className="ans-hide">What it depends on</span>
        <textarea value={text} maxLength={400} rows={3} placeholder="If at least five come and it’s under $20" onChange={event => setText(event.target.value)} />
      </label>
      {conditions.fromSaved && text === conditions.prefill && <p className="ans-saved"><Lock /> <span>From what you keep for every headcount. <b>Only you see it.</b></span></p>}
      {said}
    </div>
    {foot(<button type="button" className="ans-pill ans-ghost" onClick={() => setStep('coming')}>Back</button>,
      <><button type="button" className="ans-pill ans-ghost" disabled={busy} onClick={() => go(() => conditions.confirm({}), 'done')}>No, I’m in</button>
        <button type="button" className="ans-pill ans-go" disabled={busy || !text.trim()} onClick={next}>Next</button></>)}
  </section>;

  if (step === 'read' && conditions) return <section className="ans" aria-busy={busy}>
    {top}
    <div className="ans-q">
      <h2>Loopd read it as</h2>
      {typed && <p className="ans-raw">{typed}</p>}
      <div className="ans-conds">
        {held.min_people !== undefined && <Chip label={`At least ${held.min_people} people`} onLess={() => set({ min_people: Math.max(2, held.min_people! - 1) })} onMore={() => set({ min_people: Math.min(50, held.min_people! + 1) })} onDrop={() => set({ min_people: undefined })} />}
        {held.max_cost !== undefined && <Chip label={`It costs under $${held.max_cost}`} onLess={() => set({ max_cost: Math.max(0, held.max_cost! - 5) })} onMore={() => set({ max_cost: held.max_cost! + 5 })} onDrop={() => set({ max_cost: undefined })} />}
        {held.with_person && <Chip label={`${named[held.with_person] ?? 'A member'} is going`} onDrop={() => set({ with_person: undefined })} />}
        {held.not_with && <Chip label={`Not if ${named[held.not_with] ?? 'a member'} goes`} onDrop={() => set({ not_with: undefined })} />}
        {held.max_people !== undefined && <Chip label={`No more than ${held.max_people}`} onDrop={() => set({ max_people: undefined })} />}
        {held.other && <Chip label={`Checked by the organizer: ${held.other}`} onDrop={() => set({ other: undefined })} />}
      </div>
      <div className="ans-adds">
        {held.min_people === undefined && <button type="button" className="ans-pill ans-ghost ans-sm" onClick={() => set({ min_people: 4 })}>+ A fewest number</button>}
        {held.max_cost === undefined && <button type="button" className="ans-pill ans-ghost ans-sm" onClick={() => set({ max_cost: 20 })}>+ A cost limit</button>}
      </div>
      {said}
    </div>
    {foot(<button type="button" className="ans-pill ans-ghost" onClick={() => setStep('depends')}>Back</button>,
      <button type="button" className="ans-pill ans-go" disabled={busy} onClick={() => go(() => conditions.confirm(held), 'done')}>{Object.keys(held).length ? 'Count me in once these hold' : 'Count me in'}</button>)}
  </section>;

  const yes = answer === 'yes', on = standing?.counted ?? yes;
  return <section className="ans" aria-busy={busy}>
    {top}
    <div className="ans-q ans-done">
      <h2>{answer === 'no' ? 'Not this time.' : answer === 'maybe' ? 'Maybe, for now.' : on ? 'You’re in.' : 'Counted once it holds.'}</h2>
      {standing && yes && <div className={`ans-status ${on ? 'ans-on' : 'ans-off'}`}><span className="ans-ring">{standing.count}</span><span>{standing.line}</span></div>}
      {answer !== 'yes' && <p className="ans-hint">{hint}</p>}
      {yes && conditions && Object.keys(conditions.current).length > 0 && <p className="ans-private"><Lock /> <span>Only you see what you typed. Organizers see totals, such as how many need at least five.</span></p>}
      {said}
    </div>
    {foot(<button type="button" className="ans-pill ans-ghost" onClick={() => setStep('coming')}>Change my answer</button>,
      back ? <a className="ans-pill ans-ghost" href={back.href}>{back.label}</a> : null)}
  </section>;
}
