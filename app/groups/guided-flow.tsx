'use client';

import Link from 'next/link';
import { useActionState, useRef, useState, type KeyboardEvent } from 'react';
import { ToolIcon, type ToolPicture } from '@/components/tools/tool-icon';
import { SeatsWord } from '@/components/loading/seats';
import { startJob } from '@/app/groups/hub-actions';
import type { PortalResult } from '@/components/emba/portal-types';
import type { Question } from '@/lib/tools/jobs';

const initial: PortalResult = { status: 'idle', message: '' };
const shown = (question: Question, answer: string) => !answer ? 'Any number' : question.kind === 'when'
  ? new Date(answer).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : answer;

/**
 * Every job's guided flow (openspec organizer-hub, design D1): one plain question a screen, then the finished ask
 * with one Create pill. Enter moves on. Every answer stays in the one form, so going back loses nothing.
 */
export function GuidedFlow({ job, name, picture, questions, scope, back }: { job: string; name: string; picture: ToolPicture; questions: readonly Question[]; scope: { orgId: string; loopId: string }; back: string }) {
  const [state, submit, pending] = useActionState(startJob, initial);
  const [at, setAt] = useState(0), [answers, setAnswers] = useState<Record<string, string>>({});
  const field = useRef<HTMLInputElement>(null);
  const done = at === questions.length, question = questions[at];
  const ready = done || question.optional || Boolean(answers[question.key]?.trim());
  const next = () => { if (ready && !done) { setAt(at + 1); requestAnimationFrame(() => field.current?.focus()); } };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Enter' && !done) { event.preventDefault(); next(); } };
  const set = (key: string, text: string) => setAnswers(all => ({ ...all, [key]: text }));
  return <form action={submit} className="hub-flow" aria-label={name} onKeyDown={onKey}>
    <input type="hidden" name="job" value={job} /><input type="hidden" name="orgId" value={scope.orgId} /><input type="hidden" name="loopId" value={scope.loopId} /><input type="hidden" name="back" value={back} />
    {questions.map(each => each.key !== question?.key && <input key={each.key} type="hidden" name={`a-${each.key}`} value={answers[each.key] ?? ''} />)}
    <div className="hub-fhead"><ToolIcon tool={picture} size="small" /><b>{name}</b>
      <span className="hub-steps" aria-label={`Step ${Math.min(at + 1, questions.length + 1)} of ${questions.length + 1}`}>{[...questions, null].map((_, index) => <i key={index} data-on={index <= at || undefined} />)}</span>
      <Link className="hub-x" href={`${back}/home`} aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></Link></div>
    {done ? <div className="hub-fbody"><h2>Here is your {name.replace(/^Get an? /, '').toLowerCase()}.</h2><p className="hub-hint">Members are reached the way each of them chose. You will see it first in Open now.</p>
        <dl className="hub-sum">{questions.map(each => <div key={each.key}><dt>{each.label}</dt><dd>{shown(each, answers[each.key] ?? '')}</dd></div>)}</dl>
        {state.message && <p className="hub-err" role="alert">{state.message}</p>}</div>
      : <div className="hub-fbody"><h2><label htmlFor={`q-${question.key}`}>{question.ask}</label></h2><p className="hub-hint">{question.hint}</p>
        <input ref={field} id={`q-${question.key}`} className="hub-field" name={`a-${question.key}`} autoFocus value={answers[question.key] ?? ''} onChange={event => set(question.key, event.target.value)}
          {...question.kind === 'when' ? { type: 'datetime-local' } : question.kind === 'number' ? { type: 'number', min: 1, max: 10000, inputMode: 'numeric' as const, placeholder: 'Any number' } : { type: 'text', maxLength: 200, required: true }} />
        {question.ideas && <div className="hub-ideas">{question.ideas.map(idea => <button key={idea} type="button" className="hub-mini" onClick={() => { set(question.key, idea); field.current?.focus(); }}>{idea}</button>)}</div>}</div>}
    <div className="hub-acts">{at === 0 ? <Link className="hub-mini" href={`${back}/home`}>Back</Link> : <button type="button" className="hub-mini" onClick={() => setAt(at - 1)}>Back</button>}
      {done ? <button className="hub-start" type="submit" disabled={pending}><SeatsWord on={pending} word="Creating">Create</SeatsWord></button>
        : <button className="hub-start" type="button" onClick={next} disabled={!ready}>Next<kbd>Enter</kbd></button>}</div>
  </form>;
}
